"""Plain-English SEC EDGAR Form 8-K summarizer powered by xAI.

Downloads the primary 8-K HTML and any press-release Exhibit 99.1 from SEC EDGAR,
strips XBRL/HTML boilerplate, summarizes in 1-2 factual sentences via xAI, and
deterministically rejects any summary containing a number absent from the source text.
"""

from __future__ import annotations

import argparse
import logging
import re
import time
from typing import Any
from urllib.parse import parse_qs, urljoin, urlparse

import requests
from bs4 import BeautifulSoup

from common import configure_logging, get_sec_user_agent, get_supabase_client
from llm_client import LlmNotConfiguredError, generate_xai_text

logger = logging.getLogger("bc_intel.summarize_8k")

DEFAULT_LIMIT = 10
MAX_FILINGS_PER_RUN = 15
SEC_RATE_DELAY_S = 0.20
REQUEST_TIMEOUT_S = 20
MAX_PRIMARY_CHARS = 8000
MAX_EXHIBIT_CHARS = 8000
MAX_SUMMARY_CHARS = 600

SEC_BASE = "https://www.sec.gov"
_NUMBER_RE = re.compile(r"\b\d[\d,]*(?:\.\d+)?\b")
_ITEM_MARKER_RE = re.compile(r"\bItem\s+(?:2\.05|5\.02|1\.02)\b", re.IGNORECASE)
_TEXT_DOC_EXTS = (".htm", ".html", ".txt")

SYSTEM_PROMPT = (
    "You are a strictly factual SEC filing analyst. "
    "Write 1-2 concise plain-English sentences summarizing the material event in the "
    "provided Form 8-K (and Exhibit 99.1 if included): "
    "Item 2.05 restructuring costs or headcount impact, "
    "Item 5.02 executive name/title/departure/appointment and effective date, "
    "or Item 1.02 terminated agreement. "
    "CRITICAL RULE: Use ONLY facts and numbers explicitly present in the provided source text. "
    "Do not calculate, convert, round, combine, or invent any numbers. "
    "If a detail (headcount, dollar charge, or date) is not explicitly stated, omit it. "
    "No stock-price commentary, no speculation, no bullet lists, no preamble."
)


def clamp_limit(requested: int | None) -> int:
    """Enforce the hard per-run filing cap."""
    value = DEFAULT_LIMIT if requested is None else requested
    if value <= 0:
        return 0
    if value > MAX_FILINGS_PER_RUN:
        logger.info(
            "Requested --limit %d exceeds MAX_FILINGS_PER_RUN=%d; clamping.",
            value,
            MAX_FILINGS_PER_RUN,
        )
        return MAX_FILINGS_PER_RUN
    return value


def resolve_sec_href(href: str) -> str:
    """Resolve an SEC EDGAR href and unwrap iXBRL /ix?doc=... links."""
    raw = (href or "").strip()
    if not raw:
        return ""
    if raw.startswith("/ix?") or "://www.sec.gov/ix?" in raw:
        parsed = urlparse(raw)
        doc_vals = parse_qs(parsed.query).get("doc")
        if doc_vals and doc_vals[0]:
            raw = doc_vals[0].strip()
    if raw.startswith(("http://", "https://")):
        return raw
    return urljoin(f"{SEC_BASE}/", raw.lstrip("/"))


def build_index_url(edgar_url: str, accession_no: str) -> str | None:
    """Build the filing's {accession_no}-index.htm URL from its primary edgar_url."""
    if not edgar_url or not accession_no:
        return None
    parsed = urlparse(edgar_url.strip())
    if not parsed.path or not parsed.path.startswith("/Archives/edgar/data/"):
        return None
    base_dir = parsed.path.rsplit("/", 1)[0]
    acc = accession_no.strip()
    return f"{SEC_BASE}{base_dir}/{acc}-index.htm"


def find_exhibit_99_1_url(index_html: str) -> str | None:
    """Locate Exhibit 99.1 (press release) text/HTML URL inside an EDGAR -index.htm page."""
    soup = BeautifulSoup(index_html or "", "html.parser")
    exact_match: str | None = None
    fallback_match: str | None = None

    for tr in soup.select("table.tableFile tr"):
        cols = tr.find_all("td")
        if len(cols) < 4:
            continue
        desc = cols[1].get_text(" ", strip=True).upper()
        doc_text = cols[2].get_text(" ", strip=True).lower()
        doc_type = cols[3].get_text(" ", strip=True).upper()

        link_el = cols[2].find("a", href=True)
        if link_el is None:
            continue
        resolved = resolve_sec_href(str(link_el["href"]))
        if not resolved:
            continue

        resolved_path = urlparse(resolved).path.lower()
        if not any(resolved_path.endswith(ext) for ext in _TEXT_DOC_EXTS):
            continue
        # Skip non-exhibit archives or XBRL files
        if "index.htm" in resolved_path:
            continue

        is_exact_type = doc_type in {"EX-99.1", "EX-99.01"}
        is_exact_desc = bool(re.search(r"\b(?:EX(?:HIBIT)?[\s.-]*99\.0?1)\b", desc))
        is_exact_doc = bool(re.search(r"(?:ex|exh|exhibit)[-_]?99[-_.]?0?1\b", doc_text))
        is_generic_99 = doc_type == "EX-99"

        if is_exact_type or is_exact_desc or is_exact_doc:
            exact_match = resolved
            break
        if is_generic_99 and fallback_match is None:
            fallback_match = resolved

    return exact_match or fallback_match


def extract_clean_text(raw_html: str) -> str:
    """Strip scripts, styles, and hidden XBRL headers and normalize whitespace."""
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    for tag in soup.find_all(["script", "style", "noscript"]):
        tag.decompose()
    for tag in soup.find_all(re.compile(r"^(?:ix:header|ix:hidden)$", re.IGNORECASE)):
        tag.decompose()
    text = soup.get_text(" ", strip=True)
    return re.sub(r"\s+", " ", text).strip()


def trim_8k_text(text: str, max_chars: int = MAX_PRIMARY_CHARS) -> str:
    """Center extracted 8-K text near the earliest Item 2.05 / 5.02 / 1.02 heading."""
    if not text or len(text) <= max_chars:
        return text
    match = _ITEM_MARKER_RE.search(text)
    if match:
        start = max(0, match.start() - 300)
        return text[start : start + max_chars]
    return text[:max_chars]


def _normalize_number_token(token: str) -> str:
    return token.replace(",", "").strip()


def extract_normalized_numbers(text: str) -> list[str]:
    """Extract all numeric tokens normalized with commas removed."""
    return [_normalize_number_token(m.group(0)) for m in _NUMBER_RE.finditer(text or "")]


def _canonical_variants(norm_num: str) -> set[str]:
    variants = {norm_num}
    # Allow integer equivalence only for exact trailing zero decimals (e.g. 15.0 <-> 15)
    if "." in norm_num:
        int_part, frac_part = norm_num.split(".", 1)
        if frac_part and set(frac_part) == {"0"}:
            variants.add(int_part)
    stripped = norm_num.lstrip("0")
    if stripped and not stripped.startswith("."):
        variants.add(stripped)
    elif norm_num.startswith("0."):
        variants.add(norm_num)
    return variants


def validate_summary_numbers(summary: str, source_text: str) -> tuple[bool, list[str]]:
    """Verify every number in summary appears verbatim in source_text.

    Returns (is_valid, unmatched_numbers).
    """
    source_set: set[str] = set()
    for tok in extract_normalized_numbers(source_text):
        source_set.update(_canonical_variants(tok))

    unmatched: list[str] = []
    seen_bad: set[str] = set()
    for raw_match in _NUMBER_RE.finditer(summary or ""):
        raw_tok = raw_match.group(0)
        norm_tok = _normalize_number_token(raw_tok)
        variants = _canonical_variants(norm_tok)
        if not (variants & source_set):
            if norm_tok not in seen_bad:
                seen_bad.add(norm_tok)
                unmatched.append(raw_tok)

    return len(unmatched) == 0, unmatched


def fetch_filing_source_bundle(
    filing: dict[str, Any],
    session: requests.Session,
) -> tuple[str, str, bool]:
    """Fetch primary 8-K text + optional Exhibit 99.1 text.

    Returns (prompt_text, grounding_source_text, had_exhibit_99_1).
    """
    edgar_url = str(filing.get("edgar_url") or "").strip()
    accession_no = str(filing.get("accession_no") or "").strip()
    form_type = str(filing.get("form_type") or "8-K").strip()
    filing_date = str(filing.get("filing_date") or "").strip()
    items = [str(it).strip() for it in (filing.get("items") or []) if str(it).strip()]

    primary_resp = session.get(edgar_url, timeout=REQUEST_TIMEOUT_S)
    primary_resp.raise_for_status()
    primary_full = extract_clean_text(primary_resp.text)
    primary_trimmed = trim_8k_text(primary_full, MAX_PRIMARY_CHARS)

    exhibit_trimmed = ""
    had_exhibit = False
    index_url = build_index_url(edgar_url, accession_no)
    if index_url:
        time.sleep(SEC_RATE_DELAY_S)
        try:
            idx_resp = session.get(index_url, timeout=REQUEST_TIMEOUT_S)
            if idx_resp.status_code == 200:
                ex_url = find_exhibit_99_1_url(idx_resp.text)
                if ex_url:
                    time.sleep(SEC_RATE_DELAY_S)
                    ex_resp = session.get(ex_url, timeout=REQUEST_TIMEOUT_S)
                    if ex_resp.status_code == 200:
                        ex_full = extract_clean_text(ex_resp.text)
                        if ex_full:
                            exhibit_trimmed = ex_full[:MAX_EXHIBIT_CHARS]
                            had_exhibit = True
        except requests.RequestException as exc:
            logger.warning("Exhibit 99.1 lookup skipped for %s: %s", accession_no, type(exc).__name__)

    meta_header = (
        f"Form: {form_type}\n"
        f"Filing Date: {filing_date}\n"
        f"Items: {', '.join(items)}\n"
        f"Accession: {accession_no}"
    )

    sections = [meta_header, f"--- PRIMARY FORM 8-K ---\n{primary_trimmed}"]
    if exhibit_trimmed:
        sections.append(f"--- EXHIBIT 99.1 (PRESS RELEASE) ---\n{exhibit_trimmed}")

    prompt_text = "\n\n".join(sections)
    # Grounding validates against the exact text shown to the model (plus metadata).
    return prompt_text, prompt_text, had_exhibit


def summarize_single_filing(
    filing: dict[str, Any],
    sec_session: requests.Session,
    *,
    llm_session: requests.Session | None = None,
) -> tuple[str | None, str]:
    """Fetch, summarize, and numerically validate one 8-K filing.

    Returns (validated_summary_or_None, status_note).
    """
    prompt_text, grounding_text, had_exhibit = fetch_filing_source_bundle(filing, sec_session)
    if len(prompt_text.strip()) < 100:
        return None, "source_too_short"

    summary, model_used = generate_xai_text(
        SYSTEM_PROMPT,
        prompt_text,
        max_tokens=300,
        temperature=0.1,
        session=llm_session,
    )
    summary = re.sub(r"\s+", " ", summary).strip()
    if not summary:
        return None, "empty_summary"
    if len(summary) > MAX_SUMMARY_CHARS:
        return None, f"summary_too_long ({len(summary)} chars)"

    is_valid, unmatched = validate_summary_numbers(summary, grounding_text)
    if not is_valid:
        logger.warning(
            "REJECTED summary for %s — unmatched numbers not in source text: %s | draft=%r",
            filing.get("accession_no"),
            unmatched,
            summary,
        )
        return None, f"rejected_unmatched_numbers:{unmatched}"

    ex_label = "with_ex99_1" if had_exhibit else "primary_only"
    return summary, f"ok ({model_used}, {ex_label})"


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(
        description="Summarize SEC EDGAR Form 8-K filings with xAI (hard-capped per run)."
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_LIMIT,
        help=f"Max filings to summarize (default {DEFAULT_LIMIT}, hard cap {MAX_FILINGS_PER_RUN}).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate and validate summaries without updating Supabase.",
    )
    parser.add_argument(
        "--optional",
        action="store_true",
        help="Exit 0 cleanly if XAI_API_KEY is missing (for non-blocking daily workflow step).",
    )
    args = parser.parse_args()

    limit = clamp_limit(args.limit)
    if limit == 0:
        logger.info("Limit is 0; nothing to summarize.")
        return 0

    import os
    from common import load_env

    load_env()
    if not (os.getenv("XAI_API_KEY") or "").strip():
        if args.optional:
            logger.warning("XAI_API_KEY not configured; skipping optional SEC 8-K summarization.")
            return 0
        logger.error("XAI_API_KEY is required when running summarize_8k.py without --optional.")
        return 1

    supabase = get_supabase_client()
    filings = (
        supabase.table("sec_filings")
        .select("id, accession_no, form_type, filing_date, items, edgar_url")
        .is_("ai_summary", "null")
        .order("filing_date", desc=True)
        .limit(limit)
        .execute()
        .data
        or []
    )
    if not filings:
        logger.info("No unsummarized SEC 8-K filings pending.")
        return 0

    sec_session = requests.Session()
    sec_session.headers.update(
        {
            "User-Agent": get_sec_user_agent(),
            "Accept-Encoding": "gzip, deflate",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        }
    )

    saved = 0
    rejected = 0
    failed = 0

    for filing in filings:
        acc = filing.get("accession_no")
        try:
            summary, note = summarize_single_filing(filing, sec_session)
            if summary is None:
                if note.startswith("rejected_"):
                    rejected += 1
                else:
                    failed += 1
                logger.warning("Skipped %s: %s", acc, note)
            elif args.dry_run:
                saved += 1
                logger.info("[DRY-RUN] %s (%s): %s", acc, note, summary)
            else:
                supabase.table("sec_filings").update({"ai_summary": summary}).eq(
                    "id", filing["id"]
                ).execute()
                saved += 1
                logger.info("Saved ai_summary for %s (%s): %s", acc, note, summary)
        except LlmNotConfiguredError:
            if args.optional:
                logger.warning("XAI_API_KEY missing; aborting optional summarization cleanly.")
                return 0
            raise
        except Exception as exc:
            failed += 1
            logger.warning("Failed to summarize %s: %s", acc, exc)
        time.sleep(SEC_RATE_DELAY_S)

    logger.info(
        "SEC 8-K summarization finished: %d saved/previewed, %d rejected (number check), %d failed.",
        saved,
        rejected,
        failed,
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
