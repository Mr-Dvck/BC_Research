"""Daily rate-limited public ATS job-board ingestion (Greenhouse, Lever, Ashby).

Zero login walls, zero personal PII — aggregates only total open roles,
canonical department counts, and top office/remote location counts.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import logging
import time
from collections import Counter
from pathlib import Path
from typing import Any

import requests

from common import (
    DEFAULT_USER_AGENT,
    configure_logging,
    get_supabase_client,
    normalize_department,
)

logger = logging.getLogger("bc_intel.ats")
SEED_PATH = Path(__file__).resolve().parent / "seed_companies.json"
REQUEST_TIMEOUT_S = 15
RATE_LIMIT_DELAY_S = 0.45


def fetch_greenhouse(ats_slug: str, session: requests.Session) -> dict[str, Any] | None:
    url = f"https://boards-api.greenhouse.io/v1/boards/{ats_slug}/jobs"
    resp = session.get(url, timeout=REQUEST_TIMEOUT_S)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    data = resp.json()
    jobs = data.get("jobs") or []
    return _aggregate_jobs(
        jobs,
        dept_fn=lambda j: (j.get("departments") or [{}])[0].get("name")
        if isinstance(j.get("departments"), list) and j.get("departments")
        else None,
        title_fn=lambda j: j.get("title"),
        loc_fn=lambda j: (j.get("location") or {}).get("name")
        if isinstance(j.get("location"), dict)
        else None,
    )


def fetch_lever(ats_slug: str, session: requests.Session) -> dict[str, Any] | None:
    url = f"https://api.lever.co/v0/postings/{ats_slug}?mode=json"
    resp = session.get(url, timeout=REQUEST_TIMEOUT_S)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    jobs = resp.json()
    if not isinstance(jobs, list):
        return None
    return _aggregate_jobs(
        jobs,
        dept_fn=lambda j: (j.get("categories") or {}).get("department")
        or (j.get("categories") or {}).get("team"),
        title_fn=lambda j: j.get("text"),
        loc_fn=lambda j: (j.get("categories") or {}).get("location"),
    )


def fetch_ashby(ats_slug: str, session: requests.Session) -> dict[str, Any] | None:
    url = f"https://api.ashbyhq.com/posting-api/job-board/{ats_slug}"
    resp = session.get(url, timeout=REQUEST_TIMEOUT_S)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    data = resp.json()
    jobs = [
        j
        for j in (data.get("jobs") or [])
        if isinstance(j, dict) and j.get("isListed", True) is not False
    ]
    return _aggregate_jobs(
        jobs,
        dept_fn=lambda j: j.get("department") or j.get("team"),
        title_fn=lambda j: j.get("title"),
        loc_fn=lambda j: j.get("location"),
    )


def _aggregate_jobs(
    jobs: list[dict[str, Any]],
    *,
    dept_fn: Any,
    title_fn: Any,
    loc_fn: Any,
) -> dict[str, Any]:
    dept_counts: dict[str, int] = {
        "engineering": 0,
        "sales_gtm": 0,
        "product": 0,
        "ops": 0,
        "other": 0,
    }
    loc_counter: Counter[str] = Counter()

    for job in jobs:
        if not isinstance(job, dict):
            continue
        dept_key = normalize_department(dept_fn(job), title_fn(job))
        dept_counts[dept_key] += 1

        raw_loc = loc_fn(job)
        if isinstance(raw_loc, str) and raw_loc.strip():
            clean_loc = raw_loc.strip()[:80]
            loc_counter[clean_loc] += 1

    top_locations = dict(loc_counter.most_common(12))
    return {
        "total_open_roles": sum(dept_counts.values()),
        "dept_breakdown": dept_counts,
        "location_breakdown": top_locations,
    }


def fetch_ats_snapshot(
    provider: str,
    ats_slug: str,
    session: requests.Session,
) -> dict[str, Any] | None:
    if provider == "greenhouse":
        return fetch_greenhouse(ats_slug, session)
    if provider == "lever":
        return fetch_lever(ats_slug, session)
    if provider == "ashby":
        return fetch_ashby(ats_slug, session)
    raise ValueError(f"Unsupported ATS provider: {provider}")


def seed_companies_to_supabase(supabase: Any, seed_rows: list[dict[str, Any]]) -> None:
    """Upsert curated seed companies into public.companies in chunks."""
    chunk_size = 100
    for i in range(0, len(seed_rows), chunk_size):
        chunk = [
            {
                "slug": row["slug"],
                "name": row["name"],
                "ticker": row.get("ticker"),
                "cik": row.get("cik"),
                "ats_provider": row["ats_provider"],
                "ats_slug": row["ats_slug"],
                "sector": row.get("sector") or "Software",
                "hq_state": row.get("hq_state"),
                "website_url": row.get("website_url"),
                "is_active": True,
            }
            for row in seed_rows[i : i + chunk_size]
        ]
        supabase.table("companies").upsert(chunk, on_conflict="slug").execute()


def _filter_seed_rows(
    seed_rows: list[dict[str, Any]],
    *,
    provider: str | None = None,
    slug: str | None = None,
    limit: int | None = None,
) -> list[dict[str, Any]]:
    rows = seed_rows
    if provider:
        rows = [r for r in rows if r.get("ats_provider") == provider]
    if slug:
        rows = [r for r in rows if r.get("slug") == slug or r.get("ats_slug") == slug]
    if limit is not None:
        rows = rows[: max(0, limit)]
    return rows


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Ingest daily public ATS job counts.")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of companies polled.")
    parser.add_argument("--skip-seed", action="store_true", help="Skip upserting seed_companies.json.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch ATS boards without writing to Supabase.")
    parser.add_argument(
        "--provider",
        choices=("greenhouse", "lever", "ashby"),
        default=None,
        help="Filter ingestion to a single ATS provider.",
    )
    parser.add_argument("--slug", type=str, default=None, help="Filter ingestion to a single company slug.")
    parser.add_argument(
        "--date",
        type=str,
        default=None,
        help="Override snapshot date YYYY-MM-DD (default: today).",
    )
    parser.add_argument(
        "--sync-seed-only",
        action="store_true",
        help="Sync seed_companies.json into Supabase and exit without polling ATS boards.",
    )
    args = parser.parse_args()

    seed_rows: list[dict[str, Any]] = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    snapshot_date = (
        dt.date.fromisoformat(args.date).isoformat() if args.date else dt.date.today().isoformat()
    )

    if args.sync_seed_only:
        seed_targets = _filter_seed_rows(
            seed_rows, provider=args.provider, slug=args.slug, limit=args.limit
        )
        if args.dry_run:
            logger.info("[DRY-RUN] Would upsert %d seed companies into Supabase.", len(seed_targets))
            return 0
        supabase = get_supabase_client()
        logger.info("Syncing %d seed companies into Supabase...", len(seed_targets))
        seed_companies_to_supabase(supabase, seed_targets)
        logger.info("Seed sync complete (%d companies).", len(seed_targets))
        return 0

    session = requests.Session()
    session.headers.update({"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"})

    if args.dry_run:
        targets = _filter_seed_rows(
            seed_rows, provider=args.provider, slug=args.slug, limit=args.limit
        )
        ok = 0
        for row in targets:
            try:
                snap = fetch_ats_snapshot(row["ats_provider"], row["ats_slug"], session)
                if snap is not None:
                    ok += 1
                    logger.info(
                        "[DRY-RUN] %s (%s/%s) @ %s: %d open roles %s",
                        row["name"],
                        row["ats_provider"],
                        row["ats_slug"],
                        snapshot_date,
                        snap["total_open_roles"],
                        snap["dept_breakdown"],
                    )
                else:
                    logger.warning("[DRY-RUN] 404 board for %s (%s/%s)", row["name"], row["ats_provider"], row["ats_slug"])
            except Exception as exc:
                logger.warning("[DRY-RUN] Error fetching %s: %s", row["slug"], exc)
            time.sleep(RATE_LIMIT_DELAY_S)
        logger.info("Dry-run complete: %d/%d boards fetched.", ok, len(targets))
        return 0

    supabase = get_supabase_client()
    if not args.skip_seed:
        seed_targets = _filter_seed_rows(seed_rows, provider=args.provider, slug=args.slug)
        logger.info("Seeding %d companies into Supabase...", len(seed_targets))
        seed_companies_to_supabase(supabase, seed_targets)

    query = (
        supabase.table("companies")
        .select("id, slug, name, ats_provider, ats_slug")
        .eq("is_active", True)
        .order("id")
    )
    if args.provider:
        query = query.eq("ats_provider", args.provider)
    if args.slug:
        query = query.eq("slug", args.slug)
    if args.limit is not None:
        if args.limit <= 0:
            logger.info("Limit is <= 0; nothing to ingest.")
            return 0
        query = query.limit(args.limit)
    companies = query.execute().data or []

    upserted = 0
    failed = 0
    for company in companies:
        try:
            snap = fetch_ats_snapshot(company["ats_provider"], company["ats_slug"], session)
            if snap is None:
                logger.warning(
                    "Board not found (404) for %s (%s/%s)",
                    company["slug"],
                    company["ats_provider"],
                    company["ats_slug"],
                )
                failed += 1
            else:
                record = {
                    "company_id": company["id"],
                    "snapshot_date": snapshot_date,
                    "total_open_roles": snap["total_open_roles"],
                    "dept_breakdown": snap["dept_breakdown"],
                    "location_breakdown": snap["location_breakdown"],
                }
                supabase.table("job_snapshots").upsert(
                    record, on_conflict="company_id,snapshot_date"
                ).execute()
                upserted += 1
                logger.info(
                    "Saved snapshot %s (%s): %d roles",
                    company["slug"],
                    company["ats_provider"],
                    snap["total_open_roles"],
                )
        except Exception as exc:
            failed += 1
            logger.warning("Failed %s (%s): %s", company["slug"], company["ats_provider"], exc)
        time.sleep(RATE_LIMIT_DELAY_S)

    logger.info("ATS ingestion finished: %d upserted, %d skipped/failed.", upserted, failed)
    total_attempted = len(companies)
    if total_attempted == 0 or upserted == 0:
        logger.error("ATS ingestion failed loudly: 0 snapshots upserted out of %d companies.", total_attempted)
        return 1
    if total_attempted >= 10 and (failed / total_attempted) > 0.6:
        logger.error(
            "ATS ingestion failed loudly: excessive failure rate (%d/%d failed).",
            failed,
            total_attempted,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
