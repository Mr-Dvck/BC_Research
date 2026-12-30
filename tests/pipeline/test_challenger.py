"""Adversarial & boundary regression tests for the BC Research Python pipeline."""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PIPELINE_DIR = REPO_ROOT / "pipeline"
SEED_PATH = PIPELINE_DIR / "seed_companies.json"

if str(PIPELINE_DIR) not in sys.path:
    sys.path.insert(0, str(PIPELINE_DIR))

import common  # noqa: E402
import ingest_sec_warn  # noqa: E402
import score_signals  # noqa: E402


def test_seed_companies_strict_integrity() -> None:
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    assert len(data) >= 250

    slug_re = re.compile(r"^[a-z0-9-]+$")
    cik_re = re.compile(r"^[0-9]{10}$")
    seen_slugs: set[str] = set()
    seen_ats_pairs: set[tuple[str, str]] = set()

    for row in data:
        slug = row["slug"]
        assert slug_re.match(slug)
        assert slug not in seen_slugs, f"Duplicate slug: {slug}"
        seen_slugs.add(slug)

        pair = (row["ats_provider"], row["ats_slug"])
        assert pair not in seen_ats_pairs, f"Duplicate ATS pair: {pair}"
        seen_ats_pairs.add(pair)

        if row.get("cik") is not None:
            assert cik_re.match(row["cik"]), f"Invalid CIK for {slug}: {row['cik']}"


def test_score_zero_prev_roles_no_zero_division() -> None:
    today = dt.date(2026, 12, 30)
    res = score_signals.compute_signal_score(
        score_date=today,
        snapshots=[
            {"snapshot_date": (today - dt.timedelta(days=30)).isoformat(), "total_open_roles": 0, "dept_breakdown": {}},
            {"snapshot_date": (today - dt.timedelta(days=7)).isoformat(), "total_open_roles": 0, "dept_breakdown": {}},
            {"snapshot_date": today.isoformat(), "total_open_roles": 15, "dept_breakdown": {"engineering": 15}},
        ],
        sec_filings=[],
        warn_notices=[],
    )
    assert res["delta_7d_pct"] is None
    assert res["delta_30d_pct"] is None
    assert res["risk_score"] == 0
    assert res["status"] == "STABLE"


def test_score_ignores_future_dated_records() -> None:
    today = dt.date(2026, 12, 30)
    res = score_signals.compute_signal_score(
        score_date=today,
        snapshots=[
            {"snapshot_date": today.isoformat(), "total_open_roles": 100, "dept_breakdown": {"engineering": 50}},
            {"snapshot_date": (today + dt.timedelta(days=1)).isoformat(), "total_open_roles": 1, "dept_breakdown": {"engineering": 0}},
        ],
        sec_filings=[
            {"filing_date": (today + dt.timedelta(days=1)).isoformat(), "form_type": "8-K", "items": ["2.05"]},
        ],
        warn_notices=[
            {"notice_date": (today + dt.timedelta(days=1)).isoformat(), "state": "CA", "employees_affected": 500},
        ],
    )
    assert res["risk_score"] == 0
    assert res["status"] == "STABLE"
    assert res["signals_json"]["total_open_roles"] == 100


def test_score_multi_8k_item_deduplication_and_cap() -> None:
    today = dt.date(2026, 12, 30)
    res = score_signals.compute_signal_score(
        score_date=today,
        snapshots=[{"snapshot_date": today.isoformat(), "total_open_roles": 50, "dept_breakdown": {}}],
        sec_filings=[
            {"filing_date": (today - dt.timedelta(days=5)).isoformat(), "form_type": "8-K", "items": ["5.02", "1.02"]},
            {"filing_date": (today - dt.timedelta(days=10)).isoformat(), "form_type": "8-K", "items": ["5.02", "5.02"]},
            {"filing_date": (today - dt.timedelta(days=15)).isoformat(), "form_type": "8-K/A", "items": ["1.02"]},
        ],
        warn_notices=[],
    )
    assert res["signals_json"]["components"]["sec_filing"] == 15
    assert res["risk_score"] == 15


@pytest.mark.parametrize(
    ("raw_name", "expected_slug"),
    [
        ("Notstripe LLC", None),
        ("Blockbuster LLC", None),
        ("Blocks Inc", None),
        ("OpenAI Holdings LLC", None),
        ("Stripe, Inc.", "stripe"),
        ("Cloudflare Inc", "cloudflare"),
    ],
)
def test_match_company_rejects_false_positives(raw_name: str, expected_slug: str | None) -> None:
    companies = [
        {"id": 1, "slug": "stripe", "name": "Stripe"},
        {"id": 2, "slug": "block", "name": "Block, Inc."},
        {"id": 3, "slug": "cloudflare", "name": "Cloudflare, Inc."},
        {"id": 4, "slug": "openai", "name": "OpenAI"},
    ]
    matched = ingest_sec_warn.match_company(raw_name, companies)
    actual_slug = matched["slug"] if matched else None
    assert actual_slug == expected_slug


def test_warn_notice_hash_determinism_and_normalization() -> None:
    h1 = ingest_sec_warn.compute_notice_hash(
        company_id=1,
        state="ca ",
        notice_date="2026-12-01",
        effective_date=None,
        employees_affected=100,
        city="San Francisco ",
    )
    h2 = ingest_sec_warn.compute_notice_hash(
        company_id=1,
        state="CA",
        notice_date="2026-12-01",
        effective_date="",
        employees_affected=100,
        city="san francisco",
    )
    h_zero = ingest_sec_warn.compute_notice_hash(
        company_id=1,
        state="CA",
        notice_date="2026-12-01",
        effective_date=None,
        employees_affected=0,
        city="san francisco",
    )
    h_none = ingest_sec_warn.compute_notice_hash(
        company_id=1,
        state="CA",
        notice_date="2026-12-01",
        effective_date=None,
        employees_affected=None,
        city="san francisco",
    )
    assert h1 == h2
    assert h_zero != h_none


def test_weekly_digest_html_escapes_untrusted_text() -> None:
    movers = [
        {
            "company_id": 1,
            "slug": "evil",
            "name": "<script>alert(1)</script> Corp",
            "risk_score": 85,
            "status": "HIGH_RISK",
            "delta_30d_pct": -45.0,
            "delta_7d_pct": -20.0,
            "total_open_roles": 10,
            "bullets": ["<img src=x onerror=alert(1)>"],
        }
    ]
    rendered = score_signals.build_weekly_digest_html(movers, score_date=dt.date(2026, 12, 30))
    assert "<script>" not in rendered
    assert "<img " not in rendered
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in rendered
    assert common.normalize_company_name("Evil, Inc.") == "evil"
