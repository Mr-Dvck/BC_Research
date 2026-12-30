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


# ---------------------------------------------------------------------------
# 5. score_signals.py CLI (--dry-run, --limit) & weekly digest builders
# ---------------------------------------------------------------------------


class _FakeQuery:
    def __init__(self, table_name: str, db: dict[str, list[dict[str, Any]]], recorder: dict[str, Any]):
        self.table_name = table_name
        self.db = db
        self.recorder = recorder
        self._limit: int | None = None
        self._eq: list[tuple[str, Any]] = []
        self._gte: list[tuple[str, Any]] = []
        self._in: list[tuple[str, list[Any]]] = []

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
        return self

    def eq(self, col: str, val: Any) -> "_FakeQuery":
        self._eq.append((col, val))
        return self

    def gte(self, col: str, val: Any) -> "_FakeQuery":
        self._gte.append((col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeQuery":
        self._in.append((col, list(vals)))
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
        return self

    def limit(self, n: int) -> "_FakeQuery":
        self._limit = n
        return self

    def upsert(self, rows: list[dict[str, Any]], **_kwargs: Any) -> "_FakeQuery":
        self.recorder.setdefault("upserts", []).append((self.table_name, rows))
        return self

    def execute(self) -> Any:
        rows = list(self.db.get(self.table_name, []))
        for col, val in self._eq:
            rows = [r for r in rows if r.get(col) == val]
        for col, val in self._gte:
            rows = [r for r in rows if str(r.get(col, "")) >= str(val)]
        for col, vals in self._in:
            rows = [r for r in rows if r.get(col) in vals]
        if self._limit is not None:
            rows = rows[: self._limit]
        self.recorder.setdefault("select_limits", {})[self.table_name] = self._limit
        return type("Resp", (), {"data": rows})()


class _FakeSupabase:
    def __init__(self, db: dict[str, list[dict[str, Any]]]):
        self.db = db
        self.recorder: dict[str, Any] = {}

    def table(self, name: str) -> _FakeQuery:
        return _FakeQuery(name, self.db, self.recorder)


def test_select_weekly_digest_movers_and_build_html() -> None:
    score_mod = _import_pipeline_module("score_signals")
    company_map = {
        1: {"id": 1, "slug": "alpha-co", "name": "Alpha Co"},
        2: {"id": 2, "slug": "beta-inc", "name": "Beta & <Co>"},
        3: {"id": 3, "slug": "gamma-labs", "name": "Gamma Labs"},
        4: {"id": 4, "slug": "delta-sys", "name": "Delta Sys"},
        5: {"id": 5, "slug": "epsilon-ai", "name": "Epsilon AI"},
        6: {"id": 6, "slug": "zeta-cloud", "name": "Zeta Cloud"},
    }
    scored_rows = [
        {"company_id": 1, "risk_score": 25, "status": "STABLE", "delta_30d_pct": -10.0, "delta_7d_pct": -4.0, "signals_json": {"total_open_roles": 40, "bullets": ["Note 1"]}},
        {"company_id": 2, "risk_score": 78, "status": "HIGH_RISK", "delta_30d_pct": -35.0, "delta_7d_pct": -15.0, "signals_json": {"total_open_roles": 12, "bullets": ["<script>alert(1)</script>"]}},
        {"company_id": 3, "risk_score": 50, "status": "FREEZE_WATCH", "delta_30d_pct": -22.0, "delta_7d_pct": -8.0, "signals_json": {"total_open_roles": 20, "bullets": ["Freeze watch"]}},
        {"company_id": 4, "risk_score": 50, "status": "FREEZE_WATCH", "delta_30d_pct": -30.0, "delta_7d_pct": -12.0, "signals_json": {"total_open_roles": 15, "bullets": ["Steeper drop"]}},
        {"company_id": 5, "risk_score": 10, "status": "STABLE", "delta_30d_pct": -2.0, "delta_7d_pct": 0.0, "signals_json": {"total_open_roles": 50, "bullets": ["Stable"]}},
        {"company_id": 6, "risk_score": 65, "status": "HIGH_RISK", "delta_30d_pct": -42.0, "delta_7d_pct": -20.0, "signals_json": {"total_open_roles": 8, "bullets": ["WARN filed"]}},
        {"company_id": 999, "risk_score": 99, "status": "HIGH_RISK", "delta_30d_pct": -90.0, "delta_7d_pct": -50.0, "signals_json": {}},
    ]

    movers = score_mod.select_weekly_digest_movers(scored_rows, company_map, top_n=5)
    assert len(movers) == 5
    # Ordered by highest risk_score desc, then steepest delta asc (4 beats 3 at risk 50)
    assert [m["slug"] for m in movers] == [
        "beta-inc",
        "zeta-cloud",
        "delta-sys",
        "gamma-labs",
        "alpha-co",
    ]

    digest_html = score_mod.build_weekly_digest_html(movers, score_date=dt.date(2026, 12, 30))
    assert "BC Research Weekly Layoff" in digest_html
    assert "2026-12-30" in digest_html
    assert "Beta &amp; &lt;Co&gt;" in digest_html
    assert "<script>" not in digest_html
    assert "https://bcresearch.net/company/beta-inc" in digest_html
    assert "epsilon-ai" not in digest_html


def test_score_signals_dry_run_and_limit_cli(monkeypatch: pytest.MonkeyPatch) -> None:
    score_mod = _import_pipeline_module("score_signals")
    today = dt.date(2026, 12, 30)
    fake_sb = _FakeSupabase(
        {
            "companies": [
                {"id": 1, "slug": "alpha", "name": "Alpha", "is_active": True},
                {"id": 2, "slug": "beta", "name": "Beta", "is_active": True},
                {"id": 3, "slug": "gamma", "name": "Gamma", "is_active": True},
            ],
            "job_snapshots": [
                {"company_id": 1, "snapshot_date": (today - dt.timedelta(days=30)).isoformat(), "total_open_roles": 100, "dept_breakdown": {"engineering": 50}},
                {"company_id": 1, "snapshot_date": today.isoformat(), "total_open_roles": 60, "dept_breakdown": {"engineering": 20}},
                {"company_id": 2, "snapshot_date": today.isoformat(), "total_open_roles": 25, "dept_breakdown": {"engineering": 10}},
                {"company_id": 3, "snapshot_date": today.isoformat(), "total_open_roles": 30, "dept_breakdown": {"engineering": 15}},
            ],
            "sec_filings": [],
            "warn_notices": [],
            "subscribers": [
                {"email": "digest@example.com", "tier": "FREE", "status": "active"},
            ],
            "watchlists": [],
        }
    )

    emails_sent: list[str] = []
    monkeypatch.setattr(score_mod, "get_supabase_client", lambda: fake_sb)
    monkeypatch.setattr(score_mod, "send_resend_email", lambda **kw: emails_sent.append(kw["to"]) or True)

    # --dry-run with --limit 2 and --send-weekly-digest must write 0 rows and send 0 emails
    monkeypatch.setattr(
        sys,
        "argv",
        ["score_signals.py", "--date", today.isoformat(), "--limit", "2", "--dry-run", "--send-weekly-digest"],
    )
    rc = score_mod.main()
    assert rc == 0
    assert fake_sb.recorder.get("select_limits", {}).get("companies") == 2
    assert fake_sb.recorder.get("upserts", []) == []
    assert emails_sent == []

    # Non-dry-run with --limit 1 upserts only company 1
    monkeypatch.setattr(
        sys,
        "argv",
        ["score_signals.py", "--date", today.isoformat(), "--limit", "1"],
    )
    rc2 = score_mod.main()
    assert rc2 == 0
    upserts = fake_sb.recorder.get("upserts", [])
    assert len(upserts) == 1
    table_name, rows = upserts[0]
    assert table_name == "signal_scores"
    assert len(rows) == 1
    assert rows[0]["company_id"] == 1


# ---------------------------------------------------------------------------
# 6. ingest_sec_warn.py --skip-sec flag
# ---------------------------------------------------------------------------


def test_ingest_sec_warn_skip_sec_flag(monkeypatch: pytest.MonkeyPatch) -> None:
    mod = _import_pipeline_module("ingest_sec_warn")

    sec_called = False
    warn_called = False

    def _fail_if_called(*_args: Any, **_kwargs: Any) -> None:
        nonlocal sec_called
        sec_called = True
        raise AssertionError("fetch_edgar_submissions must not be called when --skip-sec is set")

    def _fake_warn(*_args: Any, **_kwargs: Any) -> list[dict[str, Any]]:
        nonlocal warn_called
        warn_called = True
        return []

    monkeypatch.setattr(mod, "fetch_edgar_submissions", _fail_if_called)
    monkeypatch.setattr(mod, "fetch_ny_warn_notices", _fake_warn)

    # --skip-sec --dry-run --limit 5 should skip EDGAR entirely and run WARN
    monkeypatch.setattr(
        sys,
        "argv",
        ["ingest_sec_warn.py", "--skip-sec", "--dry-run", "--limit", "5"],
    )
    assert mod.main() == 0
    assert sec_called is False
    assert warn_called is True

    # --skip-sec --skip-warn short-circuits immediately
    warn_called = False
    monkeypatch.setattr(
        sys,
        "argv",
        ["ingest_sec_warn.py", "--skip-sec", "--skip-warn"],
    )
    assert mod.main() == 0
    assert sec_called is False
    assert warn_called is False


# ---------------------------------------------------------------------------
# 7. CA EDD & TX TWC WARN XLSX parsers, DBA matching & unsubscribe tokens
# ---------------------------------------------------------------------------


def _build_xlsx_bytes(sheet_title: str, rows: list[list[Any]]) -> bytes:
    import io
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = sheet_title
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()


def test_ingest_sec_warn_dba_matching() -> None:
    mod = _import_pipeline_module("ingest_sec_warn")
    companies = [
        {"id": 1, "slug": "miro", "name": "Miro"},
        {"id": 2, "slug": "stripe", "name": "Stripe"},
    ]
    matched = mod.match_company("Realtime Board, Inc dba Miro", companies)
    assert matched is not None and matched["id"] == 1
    assert mod.match_company("Unknown Corp dba Something Else", companies) is None


def test_parse_ca_and_tx_warn_xlsx() -> None:
    mod = _import_pipeline_module("ingest_sec_warn")
    today = dt.date(2026, 12, 30)
    companies = [
        {"id": 10, "slug": "stripe", "name": "Stripe"},
        {"id": 20, "slug": "miro", "name": "Miro"},
    ]

    ca_bytes = _build_xlsx_bytes(
        "Detailed WARN Report ",
        [
            ["WARN Report Summary Note"],
            ["County/Parish", "Notice\nDate", "Processed\nDate", "Effective \nDate", "Company", "Layoff/\nClosure", "No. Of\nEmployees", "Address"],
            ["San Francisco County", dt.date(2026, 12, 1), dt.date(2026, 12, 2), dt.date(2027, 2, 1), "Stripe, Inc.", "Layoff Permanent", 85, "San Francisco CA"],
            ["Los Angeles County", dt.date(2025, 1, 1), dt.date(2025, 1, 2), dt.date(2025, 3, 1), "Stripe, Inc.", "Layoff Permanent", 20, "LA CA"],
        ],
    )
    ca_rows = mod.parse_ca_warn_xlsx(ca_bytes, companies, days=120, as_of_date=today)
    assert len(ca_rows) == 1
    assert ca_rows[0]["company_id"] == 10
    assert ca_rows[0]["state"] == "CA"
    assert ca_rows[0]["employees_affected"] == 85
    assert ca_rows[0]["notice_date"] == "2026-12-01"

    tx_bytes = _build_xlsx_bytes(
        "Sheet1",
        [
            ["NOTICE_DATE", "JOB_SITE_NAME", "COUNTY_NAME", "WDA_NAME", "TOTAL_LAYOFF_NUMBER", "LayOff_Date", "WFDD_RECEIVED_DATE", "CITY_NAME"],
            [dt.date(2026, 12, 10), "Realtime Board, Inc dba Miro", "Travis", "Capital Area", 41, dt.date(2027, 2, 10), dt.date(2026, 12, 11), "Austin"],
        ],
    )
    tx_rows = mod.parse_tx_warn_xlsx(tx_bytes, companies, days=120, as_of_date=today)
    assert len(tx_rows) == 1
    assert tx_rows[0]["company_id"] == 20
    assert tx_rows[0]["state"] == "TX"
    assert tx_rows[0]["employees_affected"] == 41
    assert tx_rows[0]["city"] == "Austin"


def test_unsubscribe_token_roundtrip(monkeypatch: pytest.MonkeyPatch) -> None:
    common = _import_pipeline_module("common")
    monkeypatch.setenv("UNSUBSCRIBE_SECRET", "unit-test-secret-key-123456")
    tok = common.create_unsubscribe_token("Analyst@Example.com ")
    assert "." in tok
    api_url, page_url = common.build_unsubscribe_urls("Analyst@Example.com ")
    assert "/api/unsubscribe?token=" in api_url
    assert "/unsubscribe?token=" in page_url


def test_tx_warn_url_year_and_missing_404_warning(caplog: pytest.LogCaptureFixture) -> None:
    import logging

    mod = _import_pipeline_module("ingest_sec_warn")
    assert mod.get_tx_warn_xlsx_url(2027) == (
        "https://www.twc.texas.gov/sites/default/files/oei/docs/warn-act-listings-2027-twc.xlsx"
    )

    class _Fake404Response:
        status_code = 404
        content = b""

        def raise_for_status(self) -> None:
            raise AssertionError("raise_for_status must not be called on HTTP 404")

    class _FakeSession:
        def get(self, url: str, timeout: int = 20) -> _Fake404Response:
            assert "warn-act-listings-2027-twc.xlsx" in url
            return _Fake404Response()

    with caplog.at_level(logging.WARNING, logger="bc_intel.sec_warn"):
        rows = mod.fetch_tx_warn_notices(
            [{"id": 1, "slug": "stripe", "name": "Stripe"}],
            _FakeSession(),  # type: ignore[arg-type]
            days=120,
            as_of_date=dt.date(2027, 1, 5),
        )

    assert rows == []
    assert any("2027" in rec.message and "404" in rec.message for rec in caplog.records)


# ---------------------------------------------------------------------------
# 8. xAI client, Exhibit 99.1 discovery, numeric grounding & hard cap
# ---------------------------------------------------------------------------


def test_xai_client_default_model_and_missing_key(monkeypatch: pytest.MonkeyPatch) -> None:
    llm = _import_pipeline_module("llm_client")
    assert llm.DEFAULT_XAI_MODEL == "grok-4.7"
    monkeypatch.delenv("XAI_MODEL", raising=False)
    monkeypatch.delenv("XAI_API_KEY", raising=False)
    # Prevent load_env from reloading .env.local during this isolated test
    monkeypatch.setattr(llm, "load_env", lambda: None)
    assert llm.get_xai_model() == "grok-4.7"
    with pytest.raises(llm.LlmNotConfiguredError):
        llm.generate_xai_text("sys", "user")


def test_find_exhibit_99_1_url() -> None:
    mod = _import_pipeline_module("summarize_8k")
    index_html = """
    <html><body>
      <table class="tableFile">
        <tr><th>Seq</th><th>Description</th><th>Document</th><th>Type</th><th>Size</th></tr>
        <tr>
          <td>1</td>
          <td>FORM 8-K</td>
          <td><a href="/ix?doc=/Archives/edgar/data/1234/0001234/doc8k.htm">doc8k.htm</a></td>
          <td>8-K</td>
          <td>25000</td>
        </tr>
        <tr>
          <td>2</td>
          <td>EXHIBIT 99.1 PRESS RELEASE</td>
          <td><a href="/Archives/edgar/data/1234/0001234/ex99-1.htm">ex99-1.htm</a></td>
          <td>EX-99.1</td>
          <td>12000</td>
        </tr>
      </table>
    </body></html>
    """
    assert mod.resolve_sec_href("/ix?doc=/Archives/edgar/data/1234/0001234/doc8k.htm") == (
        "https://www.sec.gov/Archives/edgar/data/1234/0001234/doc8k.htm"
    )
    assert mod.find_exhibit_99_1_url(index_html) == (
        "https://www.sec.gov/Archives/edgar/data/1234/0001234/ex99-1.htm"
    )
    assert mod.find_exhibit_99_1_url("<table class='tableFile'></table>") is None


def test_validate_summary_numbers_rejects_hallucinated_numbers() -> None:
    mod = _import_pipeline_module("summarize_8k")
    source = (
        "Form: 8-K Filing Date: 2026-12-23 Items: 2.05, 5.02 "
        "The company approved restructuring charges of approximately $12.5 million "
        "and expects to reduce headcount by 15%, affecting 1,200 employees."
    )
    ok_summary = (
        "In its 2026 Item 2.05 8-K filing, the company disclosed $12.5 million in "
        "restructuring charges and a 15% reduction affecting 1,200 employees."
    )
    valid, bad = mod.validate_summary_numbers(ok_summary, source)
    assert valid is True and bad == []

    bad_summary_pct = "The company plans to cut 20% of its workforce for $12.5 million."
    valid2, bad2 = mod.validate_summary_numbers(bad_summary_pct, source)
    assert valid2 is False and "20" in bad2

    bad_summary_extra = "The restructuring affects 450 employees."
    valid3, bad3 = mod.validate_summary_numbers(bad_summary_extra, source)
    assert valid3 is False and "450" in bad3


def test_summarize_8k_hard_cap() -> None:
    mod = _import_pipeline_module("summarize_8k")
    assert mod.MAX_FILINGS_PER_RUN == 15
    assert mod.clamp_limit(None) == mod.DEFAULT_LIMIT
    assert mod.clamp_limit(100) == 15
    assert mod.clamp_limit(5) == 5
    assert mod.clamp_limit(0) == 0
