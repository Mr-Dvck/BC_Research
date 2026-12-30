"""Black-box acceptance and unit tests for the BC Research Python pipeline."""

from __future__ import annotations

import datetime as dt
import importlib
import inspect
import json
import re
import sys
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
PIPELINE_DIR = REPO_ROOT / "pipeline"
SEED_PATH = PIPELINE_DIR / "seed_companies.json"

if str(PIPELINE_DIR) not in sys.path:
    sys.path.insert(0, str(PIPELINE_DIR))


def _import_pipeline_module(name: str):
    if not (PIPELINE_DIR / f"{name}.py").exists():
        pytest.fail(f"Expected pipeline module {PIPELINE_DIR / (name + '.py')} to exist")
    return importlib.import_module(name)


def _find_callable(module: Any, candidates: list[str]) -> Any:
    for attr in candidates:
        fn = getattr(module, attr, None)
        if callable(fn):
            return fn
    return None


def _call_with_accepted_kwargs(fn: Any, kwargs_pool: dict[str, Any]) -> Any:
    sig = inspect.signature(fn)
    params = sig.parameters
    accepts_varkw = any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values())
    if accepts_varkw:
        return fn(**kwargs_pool)
    filtered = {k: v for k, v in kwargs_pool.items() if k in params}
    return fn(**filtered)


# ---------------------------------------------------------------------------
# 1. seed_companies.json contract
# ---------------------------------------------------------------------------


def test_seed_companies_schema_and_uniqueness() -> None:
    assert SEED_PATH.exists(), f"Missing {SEED_PATH}"
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    assert isinstance(data, list), "seed_companies.json must be a JSON array"
    assert len(data) >= 250, f"Expected >= 250 seeded companies, got {len(data)}"

    slug_re = re.compile(r"^[a-z0-9-]+$")
    cik_re = re.compile(r"^[0-9]{10}$")
    valid_providers = {"greenhouse", "lever", "ashby"}

    seen_slugs: set[str] = set()
    seen_ats_pairs: set[tuple[str, str]] = set()

    for idx, row in enumerate(data):
        assert isinstance(row, dict), f"Row {idx} is not an object"
        slug = row.get("slug")
        name = row.get("name")
        provider = row.get("ats_provider")
        ats_slug = row.get("ats_slug")
        cik = row.get("cik")
        sector = row.get("sector")
        hq_state = row.get("hq_state")
        website_url = row.get("website_url")

        assert isinstance(slug, str) and slug_re.match(slug), f"Invalid slug at idx {idx}: {slug!r}"
        assert slug not in seen_slugs, f"Duplicate slug: {slug}"
        seen_slugs.add(slug)

        assert isinstance(name, str) and name.strip(), f"Empty name for {slug}"
        assert provider in valid_providers, f"Invalid ats_provider for {slug}: {provider!r}"
        assert isinstance(ats_slug, str) and ats_slug.strip(), f"Invalid ats_slug for {slug}"

        ats_pair = (provider, ats_slug)
        assert ats_pair not in seen_ats_pairs, f"Duplicate (ats_provider, ats_slug): {ats_pair}"
        seen_ats_pairs.add(ats_pair)

        if cik is not None:
            assert isinstance(cik, str) and cik_re.match(cik), f"Invalid 10-digit CIK for {slug}: {cik!r}"

        assert isinstance(sector, str) and sector.strip(), f"Missing sector for {slug}"
        if hq_state is not None:
            assert isinstance(hq_state, str) and len(hq_state.strip()) == 2, (
                f"Invalid hq_state for {slug}: {hq_state!r}"
            )
        if website_url is not None:
            assert isinstance(website_url, str) and website_url.startswith(("https://", "http://")), (
                f"Invalid website_url for {slug}: {website_url!r}"
            )


# ---------------------------------------------------------------------------
# 2. pipeline/common.py contract
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw_dept", "title", "expected"),
    [
        ("Engineering", "Senior Software Engineer", "engineering"),
        ("R&D", "Staff Backend Developer", "engineering"),
        ("Infrastructure", "Site Reliability Engineer", "engineering"),
        ("Data", "Machine Learning Scientist", "engineering"),
        ("Sales", "Enterprise Account Executive", "sales_gtm"),
        ("Go-To-Market", "Solutions Consultant", "sales_gtm"),
        ("Marketing", "Demand Generation Manager", "sales_gtm"),
        ("Customer Success", "Technical Account Manager", "sales_gtm"),
        ("Product", "Senior Product Manager", "product"),
        ("Design", "Staff Product Designer", "product"),
        ("Operations", "Business Operations Lead", "ops"),
        ("People", "Technical Recruiter", "ops"),
        ("Finance", "Senior Accountant", "ops"),
        ("Legal", "Corporate Counsel", "ops"),
        (None, None, "other"),
        ("", "Generalist Fellow", "other"),
    ],
)
def test_normalize_department(raw_dept: str | None, title: str | None, expected: str) -> None:
    common = _import_pipeline_module("common")
    result = common.normalize_department(raw_dept, title)
    assert result in {"engineering", "sales_gtm", "product", "ops", "other"}
    assert result == expected


@pytest.mark.parametrize(
    ("raw_name", "expected"),
    [
        ("Stripe, Inc.", "stripe"),
        ("Datadog, Inc", "datadog"),
        ("Acme Corporation", "acme"),
        ("Widget Holdings LLC", "widget holdings"),
        ("Example Co., Ltd.", "example"),
        ("Cloudflare PLC", "cloudflare"),
        ("  OpenAI   Incorporated  ", "openai"),
        ("Alpha Systems Limited", "alpha systems"),
    ],
)
def test_normalize_company_name(raw_name: str, expected: str) -> None:
    common = _import_pipeline_module("common")
    assert common.normalize_company_name(raw_name) == expected


def test_common_user_agent_constant() -> None:
    common = _import_pipeline_module("common")
    ua = getattr(common, "DEFAULT_USER_AGENT", "")
    assert isinstance(ua, str) and "BCResearchIntel" in ua and "bcresearch.net" in ua


# ---------------------------------------------------------------------------
# 3. pipeline/score_signals.py contract
# ---------------------------------------------------------------------------


def _score_via_module(
    score_mod: Any,
    *,
    score_date: dt.date,
    snapshots: list[dict[str, Any]],
    sec_filings: list[dict[str, Any]],
    warn_notices: list[dict[str, Any]],
) -> dict[str, Any]:
    """Invoke the scoring entrypoint in pipeline/score_signals.py."""
    fn = _find_callable(
        score_mod,
        [
            "compute_signal_score",
            "calculate_signal_score",
            "score_company_signals",
            "score_company",
            "evaluate_company_signals",
        ],
    )
    assert fn is not None, (
        "score_signals.py must expose a deterministic scoring function "
        "(e.g. compute_signal_score / score_company)"
    )
    result = _call_with_accepted_kwargs(
        fn,
        {
            "score_date": score_date,
            "as_of_date": score_date,
            "snapshots": snapshots,
            "job_snapshots": snapshots,
            "sec_filings": sec_filings,
            "filings": sec_filings,
            "warn_notices": warn_notices,
            "notices": warn_notices,
        },
    )
    assert isinstance(result, dict), "Scoring function must return a dict payload"
    return result


def _assert_signals_json_shape(payload: dict[str, Any]) -> None:
    signals = payload.get("signals_json", payload)
    for key in (
        "components",
        "total_open_roles",
        "prev_7d_roles",
        "prev_14d_roles",
        "prev_30d_roles",
        "bullets",
    ):
        assert key in signals, f"Missing signals_json key: {key}"

    components = signals["components"]
    for comp in ("job_velocity", "dept_freeze", "sec_filing", "warn_act"):
        assert comp in components, f"Missing signals_json.components.{comp}"
        assert isinstance(components[comp], (int, float))

    assert isinstance(signals["bullets"], list)
    assert all(isinstance(b, str) for b in signals["bullets"])


def test_score_signals_day1_nonetype_safety() -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)
    snapshots = [
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": 42,
            "dept_breakdown": {"engineering": 20, "sales_gtm": 10, "product": 5, "ops": 5, "other": 2},
        }
    ]
    res = _score_via_module(score_mod, score_date=today, snapshots=snapshots, sec_filings=[], warn_notices=[])
    assert res["risk_score"] == 0
    assert res["status"] == "STABLE"
    assert res.get("delta_7d_pct") is None
    assert res.get("delta_30d_pct") is None
    _assert_signals_json_shape(res)


def test_score_signals_expanding_thresholds() -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)

    # 30d expansion >= +10%
    snaps_30d = [
        {
            "snapshot_date": (today - dt.timedelta(days=30)).isoformat(),
            "total_open_roles": 100,
            "dept_breakdown": {"engineering": 50, "sales_gtm": 25, "product": 15, "ops": 10, "other": 0},
        },
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": 115,
            "dept_breakdown": {"engineering": 58, "sales_gtm": 29, "product": 16, "ops": 12, "other": 0},
        },
    ]
    res_30d = _score_via_module(score_mod, score_date=today, snapshots=snaps_30d, sec_filings=[], warn_notices=[])
    assert res_30d["risk_score"] < 30
    assert res_30d["status"] == "EXPANDING"
    assert res_30d["delta_30d_pct"] == pytest.approx(15.0, abs=0.1)

    # Day-7 expansion >= +5% when 30d baseline is None
    snaps_7d = [
        {
            "snapshot_date": (today - dt.timedelta(days=7)).isoformat(),
            "total_open_roles": 100,
            "dept_breakdown": {"engineering": 50, "sales_gtm": 25, "product": 15, "ops": 10, "other": 0},
        },
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": 106,
            "dept_breakdown": {"engineering": 53, "sales_gtm": 27, "product": 15, "ops": 11, "other": 0},
        },
    ]
    res_7d = _score_via_module(score_mod, score_date=today, snapshots=snaps_7d, sec_filings=[], warn_notices=[])
    assert res_7d["delta_30d_pct"] is None
    assert res_7d["status"] == "EXPANDING"


@pytest.mark.parametrize(
    ("prev_roles", "curr_roles", "expected_velocity_pts"),
    [
        (100, 55, 45),   # -45% <= -40%
        (100, 70, 35),   # -30% <= -30%
        (100, 80, 25),   # -20% <= -20%
        (100, 85, 18),   # -15% <= -15%
        (100, 90, 10),   # -10% <= -10%
        (100, 95, 5),    # -5%  <= -5%
        (100, 98, 0),    # -2%  -> 0
    ],
)
def test_score_signals_job_velocity_tiers(prev_roles: int, curr_roles: int, expected_velocity_pts: int) -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)
    # Keep engineering/product/sales flat or proportional under freeze thresholds where applicable,
    # and check the job_velocity component directly.
    snaps = [
        {
            "snapshot_date": (today - dt.timedelta(days=30)).isoformat(),
            "total_open_roles": prev_roles,
            "dept_breakdown": {"engineering": 2, "sales_gtm": 2, "product": 2, "ops": prev_roles - 6, "other": 0},
        },
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": curr_roles,
            "dept_breakdown": {"engineering": 2, "sales_gtm": 2, "product": 2, "ops": curr_roles - 6, "other": 0},
        },
    ]
    res = _score_via_module(score_mod, score_date=today, snapshots=snaps, sec_filings=[], warn_notices=[])
    _assert_signals_json_shape(res)
    signals = res.get("signals_json", res)
    assert signals["components"]["job_velocity"] == expected_velocity_pts


def test_score_signals_dept_freeze_sec_warn_and_high_risk() -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)

    # -20% overall (25 pts) + engineering -50% from 20 -> 10 (20 pts) + SEC 8-K Item 2.05 (20 pts) + WARN (15 pts) = 80
    snaps = [
        {
            "snapshot_date": (today - dt.timedelta(days=30)).isoformat(),
            "total_open_roles": 100,
            "dept_breakdown": {"engineering": 20, "sales_gtm": 40, "product": 10, "ops": 30, "other": 0},
        },
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": 80,
            "dept_breakdown": {"engineering": 10, "sales_gtm": 40, "product": 10, "ops": 20, "other": 0},
        },
    ]
    filings = [
        {
            "filing_date": (today - dt.timedelta(days=10)).isoformat(),
            "form_type": "8-K",
            "items": ["2.05", "5.02"],
        }
    ]
    notices = [
        {
            "notice_date": (today - dt.timedelta(days=15)).isoformat(),
            "state": "CA",
            "employees_affected": 120,
        }
    ]
    res = _score_via_module(score_mod, score_date=today, snapshots=snaps, sec_filings=filings, warn_notices=notices)
    _assert_signals_json_shape(res)
    comps = res.get("signals_json", res)["components"]
    assert comps["job_velocity"] == 25
    assert comps["dept_freeze"] == 20
    assert comps["sec_filing"] == 20  # 2.05 (20) + 5.02 (10) capped at 20
    assert comps["warn_act"] == 15
    assert res["risk_score"] == 80
    assert res["status"] == "HIGH_RISK"


def test_score_signals_sec_item_weights_and_stale_windows() -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)
    snaps = [
        {
            "snapshot_date": today.isoformat(),
            "total_open_roles": 50,
            "dept_breakdown": {"engineering": 25, "sales_gtm": 15, "product": 5, "ops": 5, "other": 0},
        }
    ]

    # Item 5.02 (+10) + Item 1.02 (+5) within 60d -> 15 pts; stale WARN (>90d) -> 0 pts
    res_watch_parts = _score_via_module(
        score_mod,
        score_date=today,
        snapshots=snaps,
        sec_filings=[
            {"filing_date": (today - dt.timedelta(days=20)).isoformat(), "form_type": "8-K", "items": ["5.02", "1.02"]},
            {"filing_date": (today - dt.timedelta(days=75)).isoformat(), "form_type": "8-K", "items": ["2.05"]},
        ],
        warn_notices=[
            {"notice_date": (today - dt.timedelta(days=120)).isoformat(), "state": "NY", "employees_affected": 80},
        ],
    )
    comps = res_watch_parts.get("signals_json", res_watch_parts)["components"]
    assert comps["sec_filing"] == 15
    assert comps["warn_act"] == 0
    assert res_watch_parts["risk_score"] == 15
    assert res_watch_parts["status"] == "STABLE"

    # Item 2.05 (+20) + WARN within 90d (+15) -> 35 -> FREEZE_WATCH
    res_watch = _score_via_module(
        score_mod,
        score_date=today,
        snapshots=snaps,
        sec_filings=[
            {"filing_date": (today - dt.timedelta(days=5)).isoformat(), "form_type": "8-K", "items": ["2.05"]},
        ],
        warn_notices=[
            {"notice_date": (today - dt.timedelta(days=5)).isoformat(), "state": "CA", "employees_affected": 50},
        ],
    )
    assert res_watch["risk_score"] == 35
    assert res_watch["status"] == "FREEZE_WATCH"


# ---------------------------------------------------------------------------
# 4. pipeline/ingest_sec_warn.py contract (offline fixtures only)
# ---------------------------------------------------------------------------


def test_ingest_sec_warn_entity_matching_and_notice_hash() -> None:
    mod = _import_pipeline_module("ingest_sec_warn")

    companies = [
        {"id": 1, "slug": "stripe", "name": "Stripe"},
        {"id": 2, "slug": "cloudflare-networks", "name": "Cloudflare Networks, Inc."},
        {"id": 3, "slug": "datadog", "name": "Datadog"},
        {"id": 4, "slug": "box", "name": "Box, Inc."},
    ]

    match_fn = _find_callable(
        mod,
        [
            "match_company",
            "match_company_name",
            "find_matching_company",
            "resolve_company_match",
        ],
    )
    assert match_fn is not None, "ingest_sec_warn.py must expose an entity matching helper"

    # Exact normalized match (strips Inc / LLC / Corp)
    exact_match = _call_with_accepted_kwargs(
        match_fn,
        {"raw_name": "Stripe, Inc.", "company_name": "Stripe, Inc.", "name": "Stripe, Inc.", "companies": companies},
    )
    assert exact_match is not None
    assert (exact_match["id"] if isinstance(exact_match, dict) else exact_match) == 1

    # High-threshold fuzzy match (>= 0.90 + shared first token)
    fuzzy_match = _call_with_accepted_kwargs(
        match_fn,
        {
            "raw_name": "Cloudflare Network Inc.",
            "company_name": "Cloudflare Network Inc.",
            "name": "Cloudflare Network Inc.",
            "companies": companies,
        },
    )
    assert fuzzy_match is not None
    assert (fuzzy_match["id"] if isinstance(fuzzy_match, dict) else fuzzy_match) == 2

    # False positive rejection (different first token / low similarity)
    non_match = _call_with_accepted_kwargs(
        match_fn,
        {"raw_name": "Notstripe LLC", "company_name": "Notstripe LLC", "name": "Notstripe LLC", "companies": companies},
    )
    assert non_match is None

    # Deterministic notice_hash (SHA-256 hex digest)
    hash_fn = _find_callable(
        mod,
        ["compute_notice_hash", "build_notice_hash", "make_notice_hash", "notice_hash"],
    )
    assert hash_fn is not None, "ingest_sec_warn.py must expose a deterministic notice_hash helper"

    h1 = _call_with_accepted_kwargs(
        hash_fn,
        {
            "company_id": 1,
            "state": "CA",
            "notice_date": "2026-12-01",
            "effective_date": "2027-02-01",
            "employees_affected": 150,
            "city": "San Francisco",
            "company_name": "Stripe",
        },
    )
    h2 = _call_with_accepted_kwargs(
        hash_fn,
        {
            "company_id": 1,
            "state": "CA",
            "notice_date": "2026-12-01",
            "effective_date": "2027-02-01",
            "employees_affected": 150,
            "city": "San Francisco",
            "company_name": "Stripe",
        },
    )
    h3 = _call_with_accepted_kwargs(
        hash_fn,
        {
            "company_id": 1,
            "state": "CA",
            "notice_date": "2026-12-01",
            "effective_date": "2027-02-01",
            "employees_affected": 200,
            "city": "San Francisco",
            "company_name": "Stripe",
        },
    )
    assert isinstance(h1, str) and re.fullmatch(r"[0-9a-f]{64}", h1)
    assert h1 == h2
    assert h1 != h3


def test_ingest_sec_warn_edgar_8k_parser_offline() -> None:
    mod = _import_pipeline_module("ingest_sec_warn")
    parse_fn = _find_callable(
        mod,
        [
            "extract_relevant_8k_filings",
            "parse_edgar_submissions",
            "parse_sec_submissions",
            "filter_edgar_filings",
        ],
    )
    assert parse_fn is not None, "ingest_sec_warn.py must expose an offline EDGAR submissions parser"

    today = dt.date(2026, 12, 30)
    fixture = {
        "cik": "0001108524",
        "filings": {
            "recent": {
                "form": ["8-K", "10-Q", "8-K", "8-K/A", "8-K"],
                "accessionNumber": [
                    "0001108524-26-000101",
                    "0001108524-26-000102",
                    "0001108524-26-000103",
                    "0001108524-26-000104",
                    "0001108524-25-000099",
                ],
                "filingDate": [
                    (today - dt.timedelta(days=5)).isoformat(),
                    (today - dt.timedelta(days=10)).isoformat(),
                    (today - dt.timedelta(days=12)).isoformat(),
                    (today - dt.timedelta(days=20)).isoformat(),
                    (today - dt.timedelta(days=200)).isoformat(),
                ],
                "items": [
                    ["2.05", "9.01"],
                    [],
                    ["8.01"],
                    ["5.02"],
                    ["1.02"],
                ],
                "primaryDocument": [
                    "d101_8k.htm",
                    "d102_10q.htm",
                    "d103_8k.htm",
                    "d104_8ka.htm",
                    "d099_8k.htm",
                ],
                "primaryDocDescription": [
                    "8-K",
                    "10-Q",
                    "8-K",
                    "8-K/A",
                    "8-K",
                ],
            }
        },
    }

    rows = _call_with_accepted_kwargs(
        parse_fn,
        {
            "payload": fixture,
            "submissions": fixture,
            "data": fixture,
            "cik": "0001108524",
            "company_id": 10,
            "days": 90,
            "as_of_date": today,
            "cutoff_date": today - dt.timedelta(days=90),
        },
    )
    assert isinstance(rows, list)
    accessions = {r["accession_no"] for r in rows}
    assert accessions == {"0001108524-26-000101", "0001108524-26-000104"}
    for row in rows:
        assert row["edgar_url"].startswith("https://www.sec.gov/Archives/edgar/data/1108524/")
