"""Daily SEC EDGAR 8-K (Items 2.05 / 5.02 / 1.02) & State WARN Act ingestion."""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import io
import logging
import time
from difflib import SequenceMatcher
from typing import Any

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
REQUEST_TIMEOUT_S = 15

# Public state WARN CSV/open-data endpoints (best-effort; graceful on format drift)
NY_WARN_CSV_URL = "https://data.ny.gov/api/views/8vkr-v8vh/rows.csv?accessType=DOWNLOAD"


def match_company(
    raw_name: str,
    companies: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Match an external entity name against tracked companies.

    1. Exact match on normalized company name (strips Inc/LLC/Corp/Ltd/PLC).
    2. High-threshold fuzzy match (>= 0.90 SequenceMatcher) requiring shared first token
       to avoid false positives (e.g., 'Notstripe LLC' vs 'Stripe').
    """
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


def _parse_date_flexible(val: str | None) -> str | None:
    if not val or not val.strip():
        return None
    raw = val.strip()
    for fmt in ("%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%Y/%m/%d"):
        try:
            return dt.datetime.strptime(raw.split(" ")[0], fmt).date().isoformat()
        except ValueError:
            continue
    return None


def fetch_ny_warn_notices(
    companies: list[dict[str, Any]],
    session: requests.Session,
    days: int = 120,
) -> list[dict[str, Any]]:
    """Best-effort fetch of public New York State Open Data WARN notices."""
    cutoff = (dt.date.today() - dt.timedelta(days=days)).isoformat()
    notices: list[dict[str, Any]] = []
    try:
        resp = session.get(NY_WARN_CSV_URL, timeout=20)
        if resp.status_code != 200:
            logger.info("NY WARN CSV returned HTTP %s; skipping.", resp.status_code)
            return []
        reader = csv.DictReader(io.StringIO(resp.text))
        for row in reader:
            raw_name = (
                row.get("Company")
                or row.get("Company Name")
                or row.get("Employer")
                or ""
            ).strip()
            if not raw_name:
                continue
            matched = match_company(raw_name, companies)
            if not matched:
                continue

            notice_date = _parse_date_flexible(
                row.get("Date Received") or row.get("Notice Date") or row.get("WARN Date")
            )
            if not notice_date or notice_date < cutoff:
                continue

            effective_date = _parse_date_flexible(
                row.get("Layoff Date") or row.get("Effective Date")
            )
            emp_raw = (row.get("Number Affected") or row.get("Employees Affected") or "").replace(",", "").strip()
            employees = int(emp_raw) if emp_raw.isdigit() else None
            city = (row.get("City") or row.get("Region") or "").strip()[:80] or None

            nhash = compute_notice_hash(
                company_id=matched["id"],
                state="NY",
                notice_date=notice_date,
                effective_date=effective_date,
                employees_affected=employees,
                city=city,
            )
            notices.append(
                {
                    "company_id": matched["id"],
                    "state": "NY",
                    "notice_date": notice_date,
                    "effective_date": effective_date,
                    "employees_affected": employees,
                    "city": city,
                    "source_url": NY_WARN_CSV_URL,
                    "notice_hash": nhash,
                }
            )
    except Exception as exc:
        logger.warning("NY WARN fetch skipped due to error: %s", exc)
    return notices


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Ingest SEC EDGAR 8-K and WARN notices.")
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
                "WARN dry-run finished: %d matching notices found across %d companies.",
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
        notices = fetch_ny_warn_notices(warn_companies, warn_session, days=max(args.days, 90))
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
