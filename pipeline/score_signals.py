"""Cross-source BC Signal Score (0-100) computation & Pro watchlist alert dispatch."""

from __future__ import annotations

import argparse
import datetime as dt
import logging
from typing import Any

from common import configure_logging, get_supabase_client, send_resend_email

logger = logging.getLogger("bc_intel.score")


def _parse_date(val: Any) -> dt.date | None:
    if isinstance(val, dt.date) and not isinstance(val, dt.datetime):
        return val
    if isinstance(val, str) and val.strip():
        try:
            return dt.date.fromisoformat(val.strip()[:10])
        except ValueError:
            return None
    return None


def _closest_snapshot_on_or_before(
    ordered_snaps: list[tuple[dt.date, dict[str, Any]]],
    target_date: dt.date,
    max_drift_days: int = 5,
) -> dict[str, Any] | None:
    """Find snapshot closest to target_date (within +/- max_drift_days, preferring <= target_date)."""
    best: tuple[int, dict[str, Any]] | None = None
    for sdate, snap in ordered_snaps:
        diff = abs((sdate - target_date).days)
        if diff <= max_drift_days:
            if best is None or diff < best[0]:
                best = (diff, snap)
    return best[1] if best else None


def _pct_delta(curr: int, prev: int | None) -> float | None:
    if prev is None or prev <= 0:
        return None
    return round(((curr - prev) / prev) * 100.0, 2)


def _velocity_points(drop_pct: float | None) -> int:
    if drop_pct is None or drop_pct > -5.0:
        return 0
    if drop_pct <= -40.0:
        return 45
    if drop_pct <= -30.0:
        return 35
    if drop_pct <= -20.0:
        return 25
    if drop_pct <= -15.0:
        return 18
    if drop_pct <= -10.0:
        return 10
    return 5


def compute_signal_score(
    *,
    score_date: dt.date,
    snapshots: list[dict[str, Any]],
    sec_filings: list[dict[str, Any]],
    warn_notices: list[dict[str, Any]],
) -> dict[str, Any]:
    """Deterministically compute the 0-100 BC Signal Score from cross-source records."""
    ordered: list[tuple[dt.date, dict[str, Any]]] = []
    for snap in snapshots:
        sdate = _parse_date(snap.get("snapshot_date"))
        if sdate and sdate <= score_date:
            ordered.append((sdate, snap))
    ordered.sort(key=lambda pair: pair[0])

    bullets: list[str] = []

    latest_snap = ordered[-1][1] if ordered else None
    total_open_roles = int(latest_snap.get("total_open_roles", 0)) if latest_snap else 0

    snap_7d = _closest_snapshot_on_or_before(ordered, score_date - dt.timedelta(days=7))
    snap_14d = _closest_snapshot_on_or_before(ordered, score_date - dt.timedelta(days=14))
    snap_30d = _closest_snapshot_on_or_before(ordered, score_date - dt.timedelta(days=30))

    prev_7d_roles = int(snap_7d["total_open_roles"]) if snap_7d else None
    prev_14d_roles = int(snap_14d["total_open_roles"]) if snap_14d else None
    prev_30d_roles = int(snap_30d["total_open_roles"]) if snap_30d else None

    delta_7d_pct = _pct_delta(total_open_roles, prev_7d_roles)
    delta_14d_pct = _pct_delta(total_open_roles, prev_14d_roles)
    delta_30d_pct = _pct_delta(total_open_roles, prev_30d_roles)

    # 1. Job Velocity Component (0-45 pts) — worst of 14d or 30d contraction
    candidate_deltas = [d for d in (delta_14d_pct, delta_30d_pct) if d is not None]
    worst_delta = min(candidate_deltas) if candidate_deltas else None
    job_velocity_pts = _velocity_points(worst_delta)
    if worst_delta is not None and worst_delta <= -5.0:
        bullets.append(
            f"Open roles contracted {worst_delta:.1f}% ({total_open_roles} open roles currently)."
        )
    elif delta_30d_pct is not None and delta_30d_pct >= 10.0:
        bullets.append(
            f"Hiring expanded +{delta_30d_pct:.1f}% over the last 30 days ({total_open_roles} open roles)."
        )
    elif delta_7d_pct is not None and delta_7d_pct >= 5.0:
        bullets.append(
            f"Hiring momentum up +{delta_7d_pct:.1f}% over the last 7 days ({total_open_roles} open roles)."
        )

    # 2. Department Freeze Component (0-20 pts)
    dept_freeze_pts = 0
    baseline_snap = snap_30d or snap_14d
    if latest_snap and baseline_snap:
        curr_depts = latest_snap.get("dept_breakdown") or {}
        prev_depts = baseline_snap.get("dept_breakdown") or {}
        for dept_key, label in (
            ("engineering", "Engineering"),
            ("product", "Product"),
            ("sales_gtm", "Sales/GTM"),
        ):
            prev_c = int(prev_depts.get(dept_key, 0) or 0)
            curr_c = int(curr_depts.get(dept_key, 0) or 0)
            if prev_c >= 5:
                d_pct = ((curr_c - prev_c) / prev_c) * 100.0
                if d_pct <= -40.0:
                    dept_freeze_pts = max(dept_freeze_pts, 20)
                    bullets.append(
                        f"{label} reqs plunged {d_pct:.1f}% ({prev_c} → {curr_c}), signaling a department freeze."
                    )
                elif d_pct <= -25.0:
                    dept_freeze_pts = max(dept_freeze_pts, 12)
                    bullets.append(
                        f"{label} hiring slowed {d_pct:.1f}% ({prev_c} → {curr_c})."
                    )

    # 3. SEC EDGAR 8-K Component (0-20 pts, 60-day window)
    sec_pts = 0
    sec_cutoff = score_date - dt.timedelta(days=60)
    seen_items: set[str] = set()
    for filing in sec_filings:
        fdate = _parse_date(filing.get("filing_date"))
        if not fdate or fdate < sec_cutoff or fdate > score_date:
            continue
        items = filing.get("items") or []
        for item in items:
            item_str = str(item).strip()
            if item_str in {"2.05", "5.02", "1.02"} and item_str not in seen_items:
                seen_items.add(item_str)
                if item_str == "2.05":
                    sec_pts += 20
                    bullets.append(
                        f"SEC Form 8-K Item 2.05 (Exit/Restructuring Costs) filed {fdate.isoformat()}."
                    )
                elif item_str == "5.02":
                    sec_pts += 10
                    bullets.append(
                        f"SEC Form 8-K Item 5.02 (Executive Departure/Change) filed {fdate.isoformat()}."
                    )
                elif item_str == "1.02":
                    sec_pts += 5
                    bullets.append(
                        f"SEC Form 8-K Item 1.02 (Material Agreement Termination) filed {fdate.isoformat()}."
                    )
    sec_pts = min(sec_pts, 20)

    # 4. State WARN Act Component (0-15 pts, 90-day window)
    warn_pts = 0
    warn_cutoff = score_date - dt.timedelta(days=90)
    for notice in warn_notices:
        ndate = _parse_date(notice.get("notice_date"))
        if not ndate or ndate < warn_cutoff or ndate > score_date:
            continue
        warn_pts = 15
        emp = notice.get("employees_affected")
        state = notice.get("state") or "US"
        emp_note = f" affecting {emp} employees" if emp else ""
        bullets.append(f"State WARN Act notice ({state}) filed {ndate.isoformat()}{emp_note}.")
        break

    risk_score = min(100, job_velocity_pts + dept_freeze_pts + sec_pts + warn_pts)

    if risk_score >= 60:
        status = "HIGH_RISK"
    elif risk_score >= 30:
        status = "FREEZE_WATCH"
    elif (delta_30d_pct is not None and delta_30d_pct >= 10.0) or (
        delta_30d_pct is None and delta_7d_pct is not None and delta_7d_pct >= 5.0
    ):
        status = "EXPANDING"
    else:
        status = "STABLE"

    if not bullets:
        bullets.append(
            f"Baseline tracking active with {total_open_roles} open roles and no adverse SEC/WARN triggers."
        )

    return {
        "score_date": score_date.isoformat(),
        "risk_score": risk_score,
        "status": status,
        "delta_7d_pct": delta_7d_pct,
        "delta_30d_pct": delta_30d_pct,
        "signals_json": {
            "components": {
                "job_velocity": job_velocity_pts,
                "dept_freeze": dept_freeze_pts,
                "sec_filing": sec_pts,
                "warn_act": warn_pts,
            },
            "total_open_roles": total_open_roles,
            "prev_7d_roles": prev_7d_roles,
            "prev_14d_roles": prev_14d_roles,
            "prev_30d_roles": prev_30d_roles,
            "bullets": bullets,
        },
    }


def dispatch_watchlist_alerts(supabase: Any, scored_rows: list[dict[str, Any]], company_map: dict[int, dict[str, Any]]) -> int:
    """Email PRO/TEAM subscribers when a watched company breaches threshold or enters HIGH_RISK."""
    watchlists = (
        supabase.table("watchlists")
        .select("company_id, alert_threshold_pct, subscribers!inner(email, tier, status)")
        .execute()
        .data
        or []
    )
    if not watchlists:
        return 0

    score_by_cid = {r["company_id"]: r for r in scored_rows}
    sent = 0
    for w in watchlists:
        sub = w.get("subscribers") or {}
        if sub.get("status") != "active" or sub.get("tier") not in {"PRO", "TEAM"}:
            continue
        cid = w["company_id"]
        score = score_by_cid.get(cid)
        comp = company_map.get(cid)
        if not score or not comp:
            continue

        threshold = int(w.get("alert_threshold_pct", -15))
        d30 = score.get("delta_30d_pct")
        triggered = score["status"] in {"FREEZE_WATCH", "HIGH_RISK"} or (
            d30 is not None and d30 <= threshold
        )
        if not triggered:
            continue

        bullets_html = "".join(
            f"<li>{b}</li>" for b in (score["signals_json"].get("bullets") or [])
        )
        html = (
            f"<h2>BC Research Signal Alert: {comp['name']}</h2>"
            f"<p><strong>Status:</strong> {score['status']} &nbsp;|&nbsp; "
            f"<strong>BC Signal Score:</strong> {score['risk_score']}/100</p>"
            f"<ul>{bullets_html}</ul>"
            f"<p><a href='https://bcresearch.net/company/{comp['slug']}'>View full cross-source timeline →</a></p>"
        )
        if send_resend_email(
            to=sub["email"],
            subject=f"[BC Signal Alert] {comp['name']} — {score['status']} ({score['risk_score']}/100)",
            html=html,
        ):
            sent += 1
    return sent


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Compute daily cross-source BC Signal Scores.")
    parser.add_argument("--date", type=str, default=None, help="Score date YYYY-MM-DD (default today).")
    parser.add_argument("--send-alerts", action="store_true", help="Dispatch Resend alerts for watchlist hits.")
    args = parser.parse_args()

    score_date = dt.date.fromisoformat(args.date) if args.date else dt.date.today()
    supabase = get_supabase_client()

    companies = (
        supabase.table("companies")
        .select("id, slug, name")
        .eq("is_active", True)
        .execute()
        .data
        or []
    )
    if not companies:
        logger.warning("No active companies found in Supabase.")
        return 0

    company_map = {c["id"]: c for c in companies}
    since_90d = (score_date - dt.timedelta(days=95)).isoformat()

    all_snaps = (
        supabase.table("job_snapshots")
        .select("company_id, snapshot_date, total_open_roles, dept_breakdown")
        .gte("snapshot_date", (score_date - dt.timedelta(days=40)).isoformat())
        .execute()
        .data
        or []
    )
    all_filings = (
        supabase.table("sec_filings")
        .select("company_id, filing_date, form_type, items")
        .gte("filing_date", since_90d)
        .execute()
        .data
        or []
    )
    all_warns = (
        supabase.table("warn_notices")
        .select("company_id, notice_date, state, employees_affected")
        .gte("notice_date", since_90d)
        .execute()
        .data
        or []
    )

    snaps_by_cid: dict[int, list[dict[str, Any]]] = {}
    for s in all_snaps:
        snaps_by_cid.setdefault(s["company_id"], []).append(s)
    filings_by_cid: dict[int, list[dict[str, Any]]] = {}
    for f in all_filings:
        filings_by_cid.setdefault(f["company_id"], []).append(f)
    warns_by_cid: dict[int, list[dict[str, Any]]] = {}
    for w in all_warns:
        warns_by_cid.setdefault(w["company_id"], []).append(w)

    scored_rows: list[dict[str, Any]] = []
    for comp in companies:
        cid = comp["id"]
        if cid not in snaps_by_cid and cid not in filings_by_cid and cid not in warns_by_cid:
            continue
        res = compute_signal_score(
            score_date=score_date,
            snapshots=snaps_by_cid.get(cid, []),
            sec_filings=filings_by_cid.get(cid, []),
            warn_notices=warns_by_cid.get(cid, []),
        )
        res["company_id"] = cid
        scored_rows.append(res)

    chunk_size = 100
    for i in range(0, len(scored_rows), chunk_size):
        supabase.table("signal_scores").upsert(
            scored_rows[i : i + chunk_size], on_conflict="company_id,score_date"
        ).execute()

    logger.info("Computed and upserted %d signal scores for %s.", len(scored_rows), score_date.isoformat())

    if args.send_alerts and scored_rows:
        alerts_sent = dispatch_watchlist_alerts(supabase, scored_rows, company_map)
        logger.info("Dispatched %d watchlist alert emails.", alerts_sent)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
