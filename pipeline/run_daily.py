"""Unified daily runner for the BC Research Cross-Source Intelligence pipeline.

Executes in strict order:
  1. pipeline/ingest_ats.py
  2. pipeline/ingest_sec_warn.py
  3. pipeline/score_signals.py

Fails loudly (non-zero exit immediately) if any stage fails.
"""

from __future__ import annotations

import argparse
import datetime as dt
import logging
import subprocess
import sys
from pathlib import Path

from common import configure_logging

logger = logging.getLogger("bc_intel.run_daily")
PIPELINE_DIR = Path(__file__).resolve().parent


def _run_stage(name: str, args: list[str]) -> int:
    started = dt.datetime.now(dt.timezone.utc).isoformat()
    cmd = [sys.executable, *args]
    logger.info("=== [%s] Starting stage: %s ===", started, name)
    proc = subprocess.run(cmd, cwd=str(PIPELINE_DIR.parent), check=False)
    finished = dt.datetime.now(dt.timezone.utc).isoformat()
    if proc.returncode != 0:
        logger.error(
            "=== [%s] Stage FAILED: %s (exit code %d) ===",
            finished,
            name,
            proc.returncode,
        )
        return proc.returncode
    logger.info("=== [%s] Stage OK: %s ===", finished, name)
    return 0


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(
        description="Run the full BC Research daily ingestion and scoring pipeline."
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Optional company limit passed to ATS and SEC/WARN stages.",
    )
    parser.add_argument(
        "--skip-warn",
        action="store_true",
        help="Pass --skip-warn to ingest_sec_warn.py.",
    )
    parser.add_argument(
        "--send-alerts",
        action="store_true",
        help="Pass --send-alerts to score_signals.py.",
    )
    parser.add_argument(
        "--send-weekly-digest",
        action="store_true",
        help="Pass --send-weekly-digest to score_signals.py.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Pass --dry-run to all stages without writing to Supabase.",
    )
    args = parser.parse_args()

    ats_args = [str(PIPELINE_DIR / "ingest_ats.py")]
    sec_args = [str(PIPELINE_DIR / "ingest_sec_warn.py")]
    score_args = [str(PIPELINE_DIR / "score_signals.py")]

    if args.limit is not None:
        limit_str = str(args.limit)
        ats_args.extend(["--limit", limit_str])
        sec_args.extend(["--limit", limit_str])
    if args.skip_warn:
        sec_args.append("--skip-warn")
    if args.send_alerts:
        score_args.append("--send-alerts")
    if args.send_weekly_digest:
        score_args.append("--send-weekly-digest")
    if args.dry_run:
        ats_args.append("--dry-run")
        sec_args.append("--dry-run")
        score_args.append("--dry-run")

    stages = [
        ("ingest_ats", ats_args),
        ("ingest_sec_warn", sec_args),
        ("score_signals", score_args),
    ]

    for stage_name, stage_args in stages:
        rc = _run_stage(stage_name, stage_args)
        if rc != 0:
            return rc

    logger.info("Daily BC Research pipeline completed cleanly.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
