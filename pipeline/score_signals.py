"""Cross-source BC Signal Score (0-100) computation & Pro watchlist alert dispatch."""

from __future__ import annotations

import argparse
from collections.abc import Callable
import datetime as dt
import html
import logging
from typing import Any

from common import configure_logging, get_supabase_client, send_resend_email

logger = logging.getLogger("bc_intel.score")


def fetch_all_rows(
    make_query: Callable[[], Any],
    page_size: int = 1000,
) -> list[dict[str, Any]]:
    """Paginate a PostgREST query with .order('id').range(...) past the 1,000-row cap."""
    rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        q = make_query()
        if hasattr(q, "order") and hasattr(q, "range"):
            batch = q.order("id").range(offset, offset + page_size - 1).execute().data or []
            rows.extend(batch)
            if len(batch) < page_size:
                break
            offset += page_size
        else:
            batch = q.execute().data or []
            rows.extend(batch)
            break
    return rows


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


def select_weekly_digest_movers(
    scored_rows: list[dict[str, Any]],
    company_map: dict[int, dict[str, Any]],
    top_n: int = 5,
) -> list[dict[str, Any]]:
    """Select the top N steepest hiring drops / highest risk_score companies."""
    enriched: list[tuple[tuple[int, float, str], dict[str, Any]]] = []
    for row in scored_rows:
        cid = row.get("company_id")
        comp = company_map.get(cid) if cid is not None else None
        if not comp:
            continue

        risk_score = int(row.get("risk_score") or 0)
        d30 = row.get("delta_30d_pct")
        d7 = row.get("delta_7d_pct")
        deltas = [float(d) for d in (d30, d7) if d is not None]
        steepest_delta = min(deltas) if deltas else float("inf")

        signals = row.get("signals_json") or {}
        mover = {
            "company_id": cid,
            "slug": comp.get("slug", ""),
            "name": comp.get("name", ""),
            "risk_score": risk_score,
            "status": row.get("status", "STABLE"),
            "delta_7d_pct": d7,
            "delta_30d_pct": d30,
            "total_open_roles": signals.get("total_open_roles"),
            "bullets": list(signals.get("bullets") or []),
            "score_date": row.get("score_date"),
        }
        sort_key = (-risk_score, steepest_delta, str(mover["name"]).lower())
        enriched.append((sort_key, mover))

    enriched.sort(key=lambda pair: pair[0])
    return [item for _, item in enriched[: max(0, top_n)]]


def _format_delta_badge(val: Any, label: str) -> str:
    if val is None:
        return f"{label}: n/a"
    num = float(val)
    sign = "+" if num > 0 else ""
    return f"{label}: {sign}{num:.1f}%"


def build_weekly_digest_html(
    top_movers: list[dict[str, Any]],
    *,
    score_date: dt.date | str | None = None,
    company_map: dict[int, dict[str, Any]] | None = None,
) -> str:
    """Render the Monday Free Weekly Digest HTML email for the Top 5 movers."""
    if isinstance(score_date, dt.date):
        date_str = score_date.isoformat()
    elif isinstance(score_date, str) and score_date.strip():
        date_str = score_date.strip()[:10]
    else:
        date_str = dt.date.today().isoformat()

    normalized_movers: list[dict[str, Any]] = []
    if company_map is not None and any(
        "name" not in m and m.get("company_id") in company_map for m in top_movers
    ):
        normalized_movers = select_weekly_digest_movers(top_movers, company_map, top_n=5)
    else:
        for m in top_movers[:5]:
            cid = m.get("company_id")
            comp = company_map.get(cid) if (company_map and cid is not None) else {}
            signals = m.get("signals_json") or {}
            normalized_movers.append(
                {
                    "slug": m.get("slug") or comp.get("slug", ""),
                    "name": m.get("name") or comp.get("name", "Unknown Company"),
                    "risk_score": int(m.get("risk_score") or 0),
                    "status": m.get("status", "STABLE"),
                    "delta_7d_pct": m.get("delta_7d_pct"),
                    "delta_30d_pct": m.get("delta_30d_pct"),
                    "total_open_roles": m.get("total_open_roles", signals.get("total_open_roles")),
                    "bullets": list(m.get("bullets") or signals.get("bullets") or []),
                }
            )

    rows_html: list[str] = []
    for idx, mover in enumerate(normalized_movers, start=1):
        name = html.escape(str(mover.get("name") or "Unknown Company"))
        slug = html.escape(str(mover.get("slug") or ""))
        status = html.escape(str(mover.get("status") or "STABLE"))
        risk_score = int(mover.get("risk_score") or 0)
        roles = mover.get("total_open_roles")
        roles_str = f"{int(roles)} open roles" if roles is not None else "n/a roles"
        delta_30 = html.escape(_format_delta_badge(mover.get("delta_30d_pct"), "30d"))
        delta_7 = html.escape(_format_delta_badge(mover.get("delta_7d_pct"), "7d"))
        bullets = mover.get("bullets") or []
        bullets_html = "".join(f"<li>{html.escape(str(b))}</li>" for b in bullets[:3])
        company_url = f"https://bcresearch.net/company/{slug}" if slug else "https://bcresearch.net"

        rows_html.append(
            f"<div style='margin-bottom:18px;padding:14px;border:1px solid #262936;border-radius:8px;background:#15171e;'>"
            f"<p style='margin:0 0 6px 0;font-size:16px;'><strong>#{idx} {name}</strong> "
            f"&nbsp;|&nbsp; Score: <strong>{risk_score}/100</strong> ({status})</p>"
            f"<p style='margin:0 0 8px 0;color:#a1a7b3;font-size:13px;'>"
            f"{html.escape(roles_str)} &nbsp;&bull;&nbsp; {delta_30} &nbsp;&bull;&nbsp; {delta_7}</p>"
            f"<ul style='margin:0 0 8px 18px;padding:0;font-size:13px;'>{bullets_html}</ul>"
            f"<p style='margin:0;font-size:13px;'><a href='{company_url}' style='color:#fbbf24;'>"
            f"Inspect cross-source timeline &rarr;</a></p>"
            f"</div>"
        )

    items_block = "".join(rows_html) if rows_html else "<p>No active signals recorded for this period.</p>"

    return (
        "<div style='font-family:Inter,Arial,sans-serif;background:#0e0f13;color:#f3f4f6;padding:24px;'>"
        f"<h2 style='margin:0 0 8px 0;color:#fbbf24;'>BC Research Weekly Layoff &amp; Hiring-Freeze Radar</h2>"
        f"<p style='margin:0 0 20px 0;color:#a1a7b3;font-size:14px;'>"
        f"Top 5 steepest hiring contractions &amp; highest BC Signal Scores as of {html.escape(date_str)}.</p>"
        f"{items_block}"
        "<hr style='border:none;border-top:1px solid #262936;margin:24px 0;' />"
        "<p style='font-size:12px;color:#9ca3af;margin:0;'>"
        "Powered by public ATS job feeds, SEC EDGAR Form 8-K filings, and California & Texas WARN Act notices. "
        "<a href='https://bcresearch.net/pricing' style='color:#fbbf24;'>Join the Pro Alerts Waitlist</a> "
        "| <a href='https://bcresearch.net' style='color:#fbbf24;'>bcresearch.net</a></p>"
        "</div>"
    )


def dispatch_watchlist_alerts(
    supabase: Any,
    scored_rows: list[dict[str, Any]],
    company_map: dict[int, dict[str, Any]],
    *,
    dry_run: bool = False,
) -> int:
    """Email PRO/TEAM subscribers when a watched company breaches threshold or enters HIGH_RISK."""
    watchlists = fetch_all_rows(
        lambda: supabase.table("watchlists").select(
            "company_id, alert_threshold_pct, subscribers!inner(email, tier, status)"
        )
    )
    if not watchlists:
        return 0

    score_by_cid = {r["company_id"]: r for r in scored_rows}
    sent = 0
    previewed = 0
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

        subject = f"[BC Signal Alert] {comp['name']} — {score['status']} ({score['risk_score']}/100)"
        if dry_run:
            previewed += 1
            logger.info("[DRY-RUN] Watchlist alert preview: %s (tier=%s)", subject, sub.get("tier"))
            continue

        bullets_html = "".join(
            f"<li>{html.escape(str(b))}</li>" for b in (score["signals_json"].get("bullets") or [])
        )
        html_body = (
            f"<h2>BC Research Signal Alert: {html.escape(str(comp['name']))}</h2>"
            f"<p><strong>Status:</strong> {html.escape(str(score['status']))} &nbsp;|&nbsp; "
            f"<strong>BC Signal Score:</strong> {score['risk_score']}/100</p>"
            f"<ul>{bullets_html}</ul>"
            f"<p><a href='https://bcresearch.net/company/{html.escape(str(comp['slug']))}'>View full cross-source timeline →</a></p>"
        )
        if send_resend_email(
            to=sub["email"],
            subject=subject,
            html=html_body,
        ):
            sent += 1
    if dry_run:
        logger.info("[DRY-RUN] Watchlist alerts previewed: %d (0 emails sent).", previewed)
    return sent


def dispatch_weekly_digest(
    supabase: Any,
    scored_rows: list[dict[str, Any]],
    company_map: dict[int, dict[str, Any]],
    *,
    score_date: dt.date | None = None,
    dry_run: bool = False,
    top_n: int = 5,
) -> int:
    """Compile the Top 5 movers and email the Monday Weekly Digest to active subscribers."""
    movers = select_weekly_digest_movers(scored_rows, company_map, top_n=top_n)
    if not movers:
        logger.warning("No scored movers available for weekly digest.")
        return 0

    digest_date = score_date or dt.date.today()
    subject = f"BC Research Weekly Layoff & Hiring-Freeze Radar — {digest_date.isoformat()}"
    digest_html = build_weekly_digest_html(movers, score_date=digest_date, company_map=company_map)

    subscribers = fetch_all_rows(
        lambda: supabase.table("subscribers")
        .select("email, tier, status")
        .eq("status", "active")
        .in_("tier", ["FREE", "PRO", "TEAM"])
    )

    seen_emails: set[str] = set()
    recipients: list[str] = []
    for sub in subscribers:
        if sub.get("status") != "active" or sub.get("tier") not in {"FREE", "PRO", "TEAM"}:
            continue
        email = str(sub.get("email") or "").strip().lower()
        if email and email not in seen_emails:
            seen_emails.add(email)
            recipients.append(email)

    if dry_run:
        mover_summary = ", ".join(
            f"{m['name']} ({m['risk_score']}/100, {m['status']})" for m in movers
        )
        logger.info(
            "[DRY-RUN] Weekly digest preview: subject=%r | top_movers=[%s] | recipients=%d | html_bytes=%d",
            subject,
            mover_summary,
            len(recipients),
            len(digest_html.encode("utf-8")),
        )
        return 0

    if not recipients:
        logger.info("No active subscribers found for weekly digest.")
        return 0

    sent = 0
    for email in recipients:
        if send_resend_email(to=email, subject=subject, html=digest_html):
            sent += 1
    return sent


def main() -> int:
    configure_logging()
    parser = argparse.ArgumentParser(description="Compute daily cross-source BC Signal Scores.")
    parser.add_argument("--date", type=str, default=None, help="Score date YYYY-MM-DD (default today).")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of active companies scored.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute scores and preview alert/digest payloads without writing to Supabase or sending emails.",
    )
    parser.add_argument("--send-alerts", action="store_true", help="Dispatch Resend alerts for watchlist hits.")
    parser.add_argument(
        "--send-weekly-digest",
        action="store_true",
        help="Compile Top 5 movers and dispatch the Weekly Digest email via Resend.",
    )
    args = parser.parse_args()

    score_date = dt.date.fromisoformat(args.date) if args.date else dt.date.today()
    supabase = get_supabase_client()

    if args.limit is not None:
        if args.limit <= 0:
            logger.info("Limit is <= 0; nothing to score.")
            return 0
        if args.limit <= 1000:
            companies = (
                supabase.table("companies")
                .select("id, slug, name")
                .eq("is_active", True)
                .order("id")
                .limit(args.limit)
                .execute()
                .data
                or []
            )
        else:
            companies = fetch_all_rows(
                lambda: supabase.table("companies")
                .select("id, slug, name")
                .eq("is_active", True)
            )[: args.limit]
    else:
        companies = fetch_all_rows(
            lambda: supabase.table("companies")
            .select("id, slug, name")
            .eq("is_active", True)
        )
    if not companies:
        logger.warning("No active companies found in Supabase.")
        return 0

    company_map = {c["id"]: c for c in companies}
    company_ids = list(company_map.keys())
    since_40d = (score_date - dt.timedelta(days=40)).isoformat()
    since_90d = (score_date - dt.timedelta(days=95)).isoformat()

    if args.limit is not None:
        all_snaps: list[dict[str, Any]] = []
        all_filings: list[dict[str, Any]] = []
        all_warns: list[dict[str, Any]] = []
        for i in range(0, len(company_ids), 200):
            cid_chunk = company_ids[i : i + 200]
            all_snaps.extend(
                fetch_all_rows(
                    lambda ids=cid_chunk: supabase.table("job_snapshots")
                    .select("company_id, snapshot_date, total_open_roles, dept_breakdown")
                    .gte("snapshot_date", since_40d)
                    .in_("company_id", ids)
                )
            )
            all_filings.extend(
                fetch_all_rows(
                    lambda ids=cid_chunk: supabase.table("sec_filings")
                    .select("company_id, filing_date, form_type, items")
                    .gte("filing_date", since_90d)
                    .in_("company_id", ids)
                )
            )
            all_warns.extend(
                fetch_all_rows(
                    lambda ids=cid_chunk: supabase.table("warn_notices")
                    .select("company_id, notice_date, state, employees_affected")
                    .gte("notice_date", since_90d)
                    .in_("company_id", ids)
                )
            )
    else:
        all_snaps = fetch_all_rows(
            lambda: supabase.table("job_snapshots")
            .select("company_id, snapshot_date, total_open_roles, dept_breakdown")
            .gte("snapshot_date", since_40d)
        )
        all_filings = fetch_all_rows(
            lambda: supabase.table("sec_filings")
            .select("company_id, filing_date, form_type, items")
            .gte("filing_date", since_90d)
        )
        all_warns = fetch_all_rows(
            lambda: supabase.table("warn_notices")
            .select("company_id, notice_date, state, employees_affected")
            .gte("notice_date", since_90d)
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

    if args.dry_run:
        logger.info(
            "[DRY-RUN] Computed %d signal scores for %s (skipping Supabase upsert).",
            len(scored_rows),
            score_date.isoformat(),
        )
        for mover in select_weekly_digest_movers(scored_rows, company_map, top_n=5):
            logger.info(
                "[DRY-RUN] Score preview: %s (%s) -> %d/100 [%s] (30d=%s, 7d=%s)",
                mover["name"],
                mover["slug"],
                mover["risk_score"],
                mover["status"],
                mover["delta_30d_pct"],
                mover["delta_7d_pct"],
            )
    else:
        if not scored_rows:
            logger.error(
                "Signal scoring failed loudly: 0 signal scores computed for %s.",
                score_date.isoformat(),
            )
            return 1

        chunk_size = 100
        for i in range(0, len(scored_rows), chunk_size):
            supabase.table("signal_scores").upsert(
                scored_rows[i : i + chunk_size], on_conflict="company_id,score_date"
            ).execute()

        logger.info("Computed and upserted %d signal scores for %s.", len(scored_rows), score_date.isoformat())

    if args.send_alerts and scored_rows:
        alerts_sent = dispatch_watchlist_alerts(
            supabase, scored_rows, company_map, dry_run=args.dry_run
        )
        if not args.dry_run:
            logger.info("Dispatched %d watchlist alert emails.", alerts_sent)

    if args.send_weekly_digest and scored_rows:
        digest_sent = dispatch_weekly_digest(
            supabase,
            scored_rows,
            company_map,
            score_date=score_date,
            dry_run=args.dry_run,
        )
        if not args.dry_run:
            logger.info("Dispatched %d weekly digest emails.", digest_sent)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
