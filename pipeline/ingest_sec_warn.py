"""Daily SEC EDGAR 8-K (Items 2.05 / 5.02 / 1.02) & State WARN Act (CA & TX) ingestion."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import html
import io
import logging
import re
import time
from difflib import SequenceMatcher
from typing import Any

import openpyxl
import requests

from common import (
    DEFAULT_USER_AGENT,
    configure_logging,
    get_sec_user_agent,
    get_supabase_client,
    normalize_company_name,
)

logger = logging.getLogger("bc_intel.sec_warn")

TARGET_8K_ITEMS = {"2.05", "5.02", "1.02"}
SEC_RATE_DELAY_S = 0.16  # Well below SEC's 10 req/sec ceiling
REQUEST_TIMEOUT_S = 20

# Official live public state WARN Act Excel downloads
CA_WARN_XLSX_URL = "https://edd.ca.gov/siteassets/files/jobs_and_training/warn/warn_report1.xlsx"


def get_tx_warn_xlsx_url(year: int | None = None) -> str:
    """Return the official Texas TWC WARN listings Excel URL for the given year."""
    target_year = year if year is not None else dt.date.today().year
    return (
        f"https://www.twc.texas.gov/sites/default/files/oei/docs/"
        f"warn-act-listings-{target_year}-twc.xlsx"
    )


TX_WARN_XLSX_URL = get_tx_warn_xlsx_url()

_DBA_SPLIT_RE = re.compile(r"\b(?:d/b/a|dba)\b", re.IGNORECASE)
_EXCEL_EPOCH = dt.date(1899, 12, 30)


def _match_single_name(
    raw_name: str,
    companies: list[dict[str, Any]],
) -> dict[str, Any] | None:
    norm_target = normalize_company_name(raw_name)
    if not norm_target:
        return None

    target_tokens = norm_target.split()
    target_first = target_tokens[0] if target_tokens else ""

    best_match: dict[str, Any] | None = None
    best_ratio = 0.0

    for comp in companies:
        norm_comp = normalize_company_name(str(comp.get("name", "")))
        if not norm_comp:
            continue
        if norm_comp == norm_target:
            return comp

        comp_tokens = norm_comp.split()
        comp_first = comp_tokens[0] if comp_tokens else ""
        if not comp_first or comp_first != target_first:
            continue

        ratio = SequenceMatcher(None, norm_target, norm_comp).ratio()
        if ratio >= 0.90 and ratio > best_ratio:
            best_ratio = ratio
            best_match = comp

    return best_match


def match_company(
    raw_name: str,
    companies: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Match an external entity name against tracked companies.

    1. Exact match on normalized company name (strips Inc/LLC/Corp/Ltd/PLC).
    2. High-threshold fuzzy match (>= 0.90 SequenceMatcher) requiring shared first token
       to avoid false positives (e.g., 'Notstripe LLC' vs 'Stripe').
    3. If the name includes a DBA clause (e.g. 'Realtime Board, Inc dba Miro'), also
       checks the DBA trade name.
    """
    cleaned = html.unescape(str(raw_name or "")).strip()
    if not cleaned:
        return None

    matched = _match_single_name(cleaned, companies)
    if matched is not None:
        return matched

    parts = _DBA_SPLIT_RE.split(cleaned)
    if len(parts) > 1:
        for candidate in reversed(parts):
            sub = candidate.strip(" ,;:-")
            if sub:
                matched = _match_single_name(sub, companies)
                if matched is not None:
                    return matched

    return None


def compute_notice_hash(
    *,
    company_id: int,
    state: str,
    notice_date: str,
    effective_date: str | None = None,
    employees_affected: int | None = None,
    city: str | None = None,
) -> str:
    """Deterministic SHA-256 hex digest for deduplicating WARN notices."""
    parts = [
        str(company_id),
        (state or "").strip().upper(),
        (notice_date or "").strip(),
        (effective_date or "").strip(),
        "" if employees_affected is None else str(employees_affected),
        (city or "").strip().lower(),
    ]
    raw = "|".join(parts).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def extract_relevant_8k_filings(
    payload: dict[str, Any],
    *,
    cik: str,
    company_id: int,
    days: int = 90,
    as_of_date: dt.date | None = None,
) -> list[dict[str, Any]]:
    """Parse SEC EDGAR submissions JSON and return relevant 8-K / 8-K/A filings."""
    ref_date = as_of_date or dt.date.today()
    cutoff = ref_date - dt.timedelta(days=days)

    recent = (payload.get("filings") or {}).get("recent") or {}
    forms = recent.get("form") or []
    accessions = recent.get("accessionNumber") or []
    filing_dates = recent.get("filingDate") or []
    items_list = recent.get("items") or []
    primary_docs = recent.get("primaryDocument") or []
    descriptions = recent.get("primaryDocDescription") or []

    cik_numeric = str(int(str(cik).strip()))
    results: list[dict[str, Any]] = []

    count = min(len(forms), len(accessions), len(filing_dates))
    for i in range(count):
        form = str(forms[i] or "").strip().upper()
        if form not in {"8-K", "8-K/A"}:
            continue

        fdate_str = str(filing_dates[i] or "").strip()
        try:
            fdate = dt.date.fromisoformat(fdate_str)
        except ValueError:
            continue
        if fdate < cutoff:
            continue

        raw_items = items_list[i] if i < len(items_list) else []
        if isinstance(raw_items, str):
            parsed_items = [x.strip() for x in raw_items.split(",") if x.strip()]
        elif isinstance(raw_items, list):
            parsed_items = [str(x).strip() for x in raw_items if str(x).strip()]
        else:
            parsed_items = []

        matched_items = [it for it in parsed_items if it in TARGET_8K_ITEMS]
        if not matched_items:
            continue

        accession = str(accessions[i]).strip()
        accession_nodash = accession.replace("-", "")
        primary_doc = str(primary_docs[i]).strip() if i < len(primary_docs) else ""
        edgar_url = (
            f"https://www.sec.gov/Archives/edgar/data/{cik_numeric}/{accession_nodash}/{primary_doc}"
            if primary_doc
            else f"https://www.sec.gov/Archives/edgar/data/{cik_numeric}/{accession_nodash}/"
        )
        desc = str(descriptions[i]).strip() if i < len(descriptions) else form
        item_labels = []
        if "2.05" in matched_items:
            item_labels.append("Item 2.05 (Exit/Restructuring Costs)")
        if "5.02" in matched_items:
            item_labels.append("Item 5.02 (Executive Departure/Change)")
        if "1.02" in matched_items:
            item_labels.append("Item 1.02 (Material Agreement Termination)")

        results.append(
            {
                "company_id": company_id,
                "accession_no": accession,
                "form_type": form,
                "filing_date": fdate_str,
                "items": parsed_items,
                "summary": f"{desc}: {', '.join(item_labels)}",
                "edgar_url": edgar_url,
            }
        )

    return results


def fetch_edgar_submissions(cik: str, session: requests.Session) -> dict[str, Any] | None:
    cik_padded = str(cik).strip().zfill(10)
    url = f"https://data.sec.gov/submissions/CIK{cik_padded}.json"
    resp = session.get(url, timeout=REQUEST_TIMEOUT_S)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


def _parse_date_flexible(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, dt.datetime):
        return val.date().isoformat()
    if isinstance(val, dt.date):
        return val.isoformat()
    if isinstance(val, (int, float)):
        try:
            serial = int(val)
            if 20000 <= serial <= 80000:
                return (_EXCEL_EPOCH + dt.timedelta(days=serial)).isoformat()
        except (ValueError, OverflowError):
            return None
        return None

    raw = str(val).strip()
    if not raw:
        return None
    if raw.isdigit():
        serial = int(raw)
        if 20000 <= serial <= 80000:
            return (_EXCEL_EPOCH + dt.timedelta(days=serial)).isoformat()
    first_part = raw.split(" ")[0].split("T")[0]
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%Y/%m/%d"):
        try:
            return dt.datetime.strptime(first_part, fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _parse_employees(val: Any) -> int | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        n = int(val)
        return n if n >= 0 else None
    cleaned = re.sub(r"[^0-9]", "", str(val))
    return int(cleaned) if cleaned else None


def _norm_header(cell: Any) -> str:
    text = re.sub(r"\s+", " ", str(cell or "")).strip().lower()
    return text


def _find_col(headers: list[str], candidates: tuple[str, ...]) -> int | None:
    for cand in candidates:
        for idx, h in enumerate(headers):
            if cand == h or cand in h:
                return idx
    return None


def parse_ca_warn_xlsx(
    xlsx_bytes: bytes,
    companies: list[dict[str, Any]],
    *,
    days: int = 120,
    as_of_date: dt.date | None = None,
) -> list[dict[str, Any]]:
    """Parse California EDD WARN Report Excel workbook ('Detailed WARN Report' sheet)."""
    ref_date = as_of_date or dt.date.today()
    cutoff = (ref_date - dt.timedelta(days=days)).isoformat()

    wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), read_only=True, data_only=True)
    try:
        target_sheet = None
        for name in wb.sheetnames:
            if name.strip().lower() == "detailed warn report":
                target_sheet = wb[name]
                break
        if target_sheet is None:
            for name in wb.sheetnames:
                if "detailed" in name.lower() and "warn" in name.lower():
                    target_sheet = wb[name]
                    break
        if target_sheet is None:
            raise ValueError(f"Could not locate 'Detailed WARN Report' sheet in CA workbook: {wb.sheetnames}")

        headers: list[str] = []
        col_company: int | None = None
        col_notice: int | None = None
        col_effective: int | None = None
        col_employees: int | None = None
        col_county: int | None = None
        col_address: int | None = None

        notices: list[dict[str, Any]] = []
        for row in target_sheet.iter_rows(values_only=True):
            if not row:
                continue
            if not headers:
                normed = [_norm_header(c) for c in row]
                if any("company" in h for h in normed) and any("notice" in h for h in normed):
                    headers = normed
                    col_company = _find_col(headers, ("company", "employer"))
                    col_notice = _find_col(headers, ("notice date", "notice"))
                    col_effective = _find_col(headers, ("effective date", "effective"))
                    col_employees = _find_col(headers, ("no. of employees", "employees"))
                    col_county = _find_col(headers, ("county/parish", "county"))
                    col_address = _find_col(headers, ("address", "city"))
                continue

            if col_company is None or col_company >= len(row):
                continue
            raw_company = html.unescape(str(row[col_company] or "")).strip()
            if not raw_company:
                continue

            matched = match_company(raw_company, companies)
            if not matched:
                continue

            notice_date = _parse_date_flexible(
                row[col_notice] if col_notice is not None and col_notice < len(row) else None
            )
            if not notice_date or notice_date < cutoff:
                continue

            effective_date = _parse_date_flexible(
                row[col_effective] if col_effective is not None and col_effective < len(row) else None
            )
            employees = _parse_employees(
                row[col_employees] if col_employees is not None and col_employees < len(row) else None
            )

            city: str | None = None
            if col_county is not None and col_county < len(row) and row[col_county]:
                city = html.unescape(str(row[col_county])).strip()[:80] or None
            if not city and col_address is not None and col_address < len(row) and row[col_address]:
                city = html.unescape(str(row[col_address])).strip()[:80] or None

            nhash = compute_notice_hash(
                company_id=matched["id"],
                state="CA",
                notice_date=notice_date,
                effective_date=effective_date,
                employees_affected=employees,
                city=city,
            )
            notices.append(
                {
                    "company_id": matched["id"],
                    "state": "CA",
                    "notice_date": notice_date,
                    "effective_date": effective_date,
                    "employees_affected": employees,
                    "city": city,
                    "source_url": CA_WARN_XLSX_URL,
                    "notice_hash": nhash,
                }
            )
        return notices
    finally:
        wb.close()


def parse_tx_warn_xlsx(
    xlsx_bytes: bytes,
    companies: list[dict[str, Any]],
    *,
    days: int = 120,
    as_of_date: dt.date | None = None,
    source_url: str | None = None,
) -> list[dict[str, Any]]:
    """Parse Texas TWC WARN Act Listings Excel workbook for the active year."""
    ref_date = as_of_date or dt.date.today()
    cutoff = (ref_date - dt.timedelta(days=days)).isoformat()
    resolved_url = source_url or get_tx_warn_xlsx_url(ref_date.year)

    wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), read_only=True, data_only=True)
    try:
        sheet = wb.worksheets[0]
        headers: list[str] = []
        col_company: int | None = None
        col_notice: int | None = None
        col_effective: int | None = None
        col_employees: int | None = None
        col_city: int | None = None
        col_county: int | None = None

        notices: list[dict[str, Any]] = []
        for row in sheet.iter_rows(values_only=True):
            if not row:
                continue
            if not headers:
                normed = [_norm_header(c) for c in row]
                if any("job_site_name" in h or "company" in h for h in normed) and any(
                    "notice" in h for h in normed
                ):
                    headers = normed
                    col_company = _find_col(headers, ("job_site_name", "company", "employer"))
                    col_notice = _find_col(headers, ("notice_date", "notice date", "wfdd_received_date"))
                    col_effective = _find_col(headers, ("layoff_date", "effective_date", "effective"))
                    col_employees = _find_col(headers, ("total_layoff_number", "employees", "affected"))
                    col_city = _find_col(headers, ("city_name", "city"))
                    col_county = _find_col(headers, ("county_name", "county"))
                continue

            if col_company is None or col_company >= len(row):
                continue
            raw_company = html.unescape(str(row[col_company] or "")).replace("\n", " ").strip()
            if not raw_company:
                continue

            matched = match_company(raw_company, companies)
            if not matched:
                continue

            notice_date = _parse_date_flexible(
                row[col_notice] if col_notice is not None and col_notice < len(row) else None
            )
            if not notice_date or notice_date < cutoff:
                continue

            effective_date = _parse_date_flexible(
                row[col_effective] if col_effective is not None and col_effective < len(row) else None
            )
            employees = _parse_employees(
                row[col_employees] if col_employees is not None and col_employees < len(row) else None
            )

            city: str | None = None
            if col_city is not None and col_city < len(row) and row[col_city]:
                city = html.unescape(str(row[col_city])).replace("\n", " ").strip()[:80] or None
            if not city and col_county is not None and col_county < len(row) and row[col_county]:
                city = html.unescape(str(row[col_county])).replace("\n", " ").strip()[:80] or None

            nhash = compute_notice_hash(
                company_id=matched["id"],
                state="TX",
                notice_date=notice_date,
                effective_date=effective_date,
                employees_affected=employees,
                city=city,
            )
            notices.append(
                {
                    "company_id": matched["id"],
                    "state": "TX",
                    "notice_date": notice_date,
                    "effective_date": effective_date,
                    "employees_affected": employees,
                    "city": city,
                    "source_url": resolved_url,
                    "notice_hash": nhash,
                }
            )
        return notices
    finally:
        wb.close()


def fetch_ca_warn_notices(
    companies: list[dict[str, Any]],
    session: requests.Session,
    days: int = 120,
) -> list[dict[str, Any]]:
    """Fetch and parse live California EDD WARN Report XLSX."""
    resp = session.get(CA_WARN_XLSX_URL, timeout=REQUEST_TIMEOUT_S)
    resp.raise_for_status()
    return parse_ca_warn_xlsx(resp.content, companies, days=days)


def fetch_tx_warn_notices(
    companies: list[dict[str, Any]],
    session: requests.Session,
    days: int = 120,
    *,
    as_of_date: dt.date | None = None,
) -> list[dict[str, Any]]:
    """Fetch and parse live Texas TWC WARN Act Listings XLSX for the current year."""
    ref_date = as_of_date or dt.date.today()
    url = get_tx_warn_xlsx_url(ref_date.year)
    resp = session.get(url, timeout=REQUEST_TIMEOUT_S)
    if resp.status_code == 404:
        logger.warning(
            "Texas TWC WARN file for %d not found (HTTP 404): %s",
            ref_date.year,
            url,
        )
        return []
    resp.raise_for_status()
    return parse_tx_warn_xlsx(
        resp.content,
        companies,
        days=days,
        as_of_date=ref_date,
        source_url=url,
    )


def fetch_state_warn_notices(
    companies: list[dict[str, Any]],
    session: requests.Session,
    days: int = 120,
) -> tuple[list[dict[str, Any]], int, int]:
    """Fetch CA EDD + TX TWC WARN notices.

    Returns (combined_notices, succeeded_feeds, failed_feeds).
    """
    combined: list[dict[str, Any]] = []
    succeeded = 0
    failed = 0

    for label, fn in (
        ("CA EDD", fetch_ca_warn_notices),
        ("TX TWC", fetch_tx_warn_notices),
    ):
        try:
            rows = fn(companies, session, days=days)
            combined.extend(rows)
            succeeded += 1
            logger.info("%s WARN feed parsed: %d matched notices.", label, len(rows))
        except Exception as exc:
            failed += 1
            logger.warning("%s WARN fetch failed: %s", label, exc)

    return combined, succeeded, failed


def fetch_ny_warn_notices(
    companies: list[dict[str, Any]],
    session: requests.Session,
    days: int = 120,
) -> list[dict[str, Any]]:
    """Deprecated compatibility wrapper; NY Socrata CSV retired (HTTP 410).

    Delegates to live CA EDD + TX TWC feeds so legacy callers/tests continue working.
    """
    notices, _ok, _err = fetch_state_warn_notices(companies, session, days=days)
    return notices


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Ingest SEC EDGAR 8-K and CA/TX WARN notices.")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of companies polled.")
    parser.add_argument("--days", type=int, default=90, help="Lookback window in days.")
    parser.add_argument("--skip-sec", action="store_true", help="Skip SEC EDGAR 8-K fetch.")
    parser.add_argument("--skip-warn", action="store_true", help="Skip State WARN Act fetch.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch without writing to Supabase.")
    args = parser.parse_args()

    if args.skip_sec and args.skip_warn:
        logger.info("Both --skip-sec and --skip-warn specified; nothing to ingest.")
        return 0

    sec_session = requests.Session()
    sec_session.headers.update(
        {
            "User-Agent": get_sec_user_agent(),
            "Accept-Encoding": "gzip, deflate",
            "Accept": "application/json",
        }
    )

    if args.dry_run:
        from ingest_ats import SEED_PATH
        import json

        seed_rows = json.loads(SEED_PATH.read_text(encoding="utf-8"))
        total_found = 0
        if not args.skip_sec:
            cik_rows = [r for r in seed_rows if r.get("cik")]
            if args.limit is not None:
                cik_rows = cik_rows[: max(0, args.limit)]
            for idx, row in enumerate(cik_rows, start=1):
                try:
                    payload = fetch_edgar_submissions(row["cik"], sec_session)
                    if payload:
                        filings = extract_relevant_8k_filings(
                            payload, cik=row["cik"], company_id=idx, days=args.days
                        )
                        total_found += len(filings)
                        logger.info(
                            "[DRY-RUN] %s (CIK %s): %d relevant 8-K filings",
                            row["name"],
                            row["cik"],
                            len(filings),
                        )
                except Exception as exc:
                    logger.warning("[DRY-RUN] SEC error for %s: %s", row["slug"], exc)
                time.sleep(SEC_RATE_DELAY_S)
            logger.info(
                "SEC dry-run finished: %d relevant 8-K filings found across %d companies.",
                total_found,
                len(cik_rows),
            )

        if not args.skip_warn:
            dry_companies = [{"id": idx, **row} for idx, row in enumerate(seed_rows, start=1)]
            if args.limit is not None:
                dry_companies = dry_companies[: max(0, args.limit)]
            warn_session = requests.Session()
            warn_session.headers.update({"User-Agent": DEFAULT_USER_AGENT})
            notices = fetch_ny_warn_notices(
                dry_companies, warn_session, days=max(args.days, 90)
            )
            logger.info(
                "WARN dry-run finished: %d matching CA/TX notices found across %d companies.",
                len(notices),
                len(dry_companies),
            )
        return 0

    supabase = get_supabase_client()
    all_companies = (
        supabase.table("companies")
        .select("id, slug, name, cik")
        .eq("is_active", True)
        .order("id")
        .execute()
        .data
        or []
    )

    sec_upserted = 0
    sec_errors = 0
    if not args.skip_sec:
        cik_companies = [c for c in all_companies if c.get("cik")]
        if args.limit is not None:
            cik_companies = cik_companies[: max(0, args.limit)]

        for comp in cik_companies:
            try:
                payload = fetch_edgar_submissions(comp["cik"], sec_session)
                if payload:
                    filings = extract_relevant_8k_filings(
                        payload,
                        cik=comp["cik"],
                        company_id=comp["id"],
                        days=args.days,
                    )
                    if filings:
                        supabase.table("sec_filings").upsert(
                            filings, on_conflict="accession_no"
                        ).execute()
                        sec_upserted += len(filings)
                        logger.info("Saved %d 8-K filings for %s", len(filings), comp["slug"])
            except Exception as exc:
                sec_errors += 1
                logger.warning("SEC error for %s: %s", comp["slug"], exc)
            time.sleep(SEC_RATE_DELAY_S)

        if cik_companies and sec_errors == len(cik_companies):
            logger.error(
                "SEC EDGAR ingestion failed loudly: all %d CIK requests failed.",
                len(cik_companies),
            )
            return 1

    warn_upserted = 0
    if not args.skip_warn:
        warn_companies = (
            all_companies[: max(0, args.limit)]
            if (args.skip_sec and args.limit is not None)
            else all_companies
        )
        warn_session = requests.Session()
        warn_session.headers.update({"User-Agent": DEFAULT_USER_AGENT})
        notices, warn_ok, warn_fail = fetch_state_warn_notices(
            warn_companies, warn_session, days=max(args.days, 120)
        )
        if warn_ok == 0 and warn_fail > 0:
            logger.error(
                "WARN ingestion failed loudly: all %d state feeds (CA EDD, TX TWC) failed.",
                warn_fail,
            )
            return 1
        if notices:
            deduped_notices = list({n["notice_hash"]: n for n in notices}.values())
            supabase.table("warn_notices").upsert(
                deduped_notices, on_conflict="notice_hash"
            ).execute()
            warn_upserted = len(deduped_notices)

    logger.info(
        "SEC/WARN ingestion complete: %d SEC filings, %d WARN notices upserted.",
        sec_upserted,
        warn_upserted,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
