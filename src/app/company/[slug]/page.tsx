import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  ExternalLink,
  FileWarning,
  Scale,
  Briefcase,
} from "lucide-react";
import { getCompanyDetail } from "@/lib/data";
import { SignalBadge, RiskScorePill } from "@/components/SignalBadge";
import { HiringTrendChart } from "@/components/HiringTrendChart";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export const revalidate = 300;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { company } = await getCompanyDetail(slug);
  if (!company) {
    return { title: "Company Not Found" };
  }
  const year = new Date().getFullYear();
  return {
    title: `${company.name} Hiring Velocity & SEC 8-K Tracker (${year})`,
    description: `Daily ${company.name} open roles by department (${company.ats_provider}), SEC EDGAR 8-K restructuring filings, and California & Texas WARN Act notices.`,
  };
}

export default async function CompanyProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { company, snapshots, filings, warnNotices } =
    await getCompanyDetail(slug);

  if (!company) {
    notFound();
  }

  const hasBaseline30d =
    company.delta_30d_pct !== null &&
    company.signals_json?.prev_30d_roles !== null &&
    company.signals_json?.prev_30d_roles !== undefined &&
    snapshots.length >= 30;

  const depts = company.dept_breakdown ?? {
    engineering: 0,
    sales_gtm: 0,
    product: 0,
    ops: 0,
    other: 0,
  };
  const bullets = hasBaseline30d
    ? (company.signals_json?.bullets ?? [])
    : [
        `Collecting 30-day baseline (${snapshots.length}/30 daily ATS snapshots captured so far).`,
        `Tracked daily via public ${company.ats_provider} job board feed (${company.ats_slug}).`,
        "BC Signal Score and status classification activate automatically once 30 days of data are recorded.",
      ];

  return (
    <main className="max-w-6xl mx-auto px-6 py-12 space-y-12">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-300 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Radar
      </Link>

      {/* HEADER CARD */}
      <section className="rounded-2xl p-6 sm:p-8 bg-[#15171e] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl sm:text-4xl font-bold text-white">
              {company.name}
            </h1>
            {company.ticker && (
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 border border-white/10 text-amber-300">
                {company.ticker}
              </span>
            )}
            <SignalBadge
              status={company.status}
              hasBaseline30d={hasBaseline30d}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-zinc-400">
            <span>{company.sector}</span>
            {company.hq_state && <span>• HQ: {company.hq_state}</span>}
            <span>• ATS: {company.ats_provider}</span>
            {company.cik && <span>• SEC CIK: {company.cik}</span>}
            {company.website_url && (
              <a
                href={company.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-amber-300 hover:underline"
              >
                Website <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 shrink-0">
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-400">
              BC Signal Score
            </div>
            <div className="text-2xl mt-0.5">
              <RiskScorePill
                score={company.risk_score}
                hasBaseline30d={hasBaseline30d}
              />
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-400">
              Open Roles
            </div>
            <div className="text-2xl font-mono font-bold text-white mt-0.5">
              {company.total_open_roles ?? "—"}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase text-zinc-400">
              30d Delta
            </div>
            <div className="text-sm font-mono font-bold text-zinc-300 mt-2">
              {hasBaseline30d && company.delta_30d_pct !== null
                ? `${company.delta_30d_pct > 0 ? "+" : ""}${company.delta_30d_pct.toFixed(1)}%`
                : "Collecting data"}
            </div>
          </div>
          <Link
            href="/pricing"
            className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-mono text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 transition-colors"
          >
            <Bell className="w-3.5 h-3.5" />
            Join Waitlist
          </Link>
        </div>
      </section>

      {/* CHART + SIGNAL BREAKDOWN */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">
                Open Roles &amp; Department Snapshots
              </h2>
              <p className="text-xs text-zinc-400">
                Daily aggregate counts from public {company.ats_provider} job
                board
              </p>
            </div>
            <Briefcase className="w-4 h-4 text-amber-300" />
          </div>

          <HiringTrendChart snapshots={snapshots} />

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            {(
              [
                ["Engineering", depts.engineering],
                ["Sales / GTM", depts.sales_gtm],
                ["Product", depts.product],
                ["Ops / G&A", depts.ops],
                ["Other", depts.other],
              ] as const
            ).map(([label, val]) => (
              <div
                key={label}
                className="rounded-xl p-3 bg-[#0e0f13] border border-white/10"
              >
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  {label}
                </div>
                <div className="text-lg font-mono font-bold text-white mt-0.5">
                  {val}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-5">
          <h2 className="text-base font-bold text-white">
            Cross-Source Signal Factors
          </h2>

          <ul className="space-y-3 text-xs text-zinc-300 leading-relaxed">
            {bullets.map((b, idx) => (
              <li
                key={idx}
                className="p-3 rounded-xl bg-[#0e0f13] border border-white/10"
              >
                {b}
              </li>
            ))}
          </ul>

          {hasBaseline30d && company.signals_json?.components && (
            <div className="pt-3 border-t border-white/10 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-zinc-400">
                <span>Job Velocity (max 45)</span>
                <span className="text-white">
                  {company.signals_json.components.job_velocity}
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Dept Freeze (max 20)</span>
                <span className="text-white">
                  {company.signals_json.components.dept_freeze}
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>SEC 8-K Trigger (max 20)</span>
                <span className="text-white">
                  {company.signals_json.components.sec_filing}
                </span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>CA/TX WARN Trigger (max 15)</span>
                <span className="text-white">
                  {company.signals_json.components.warn_act}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* SEC EDGAR & CA/TX WARN TIMELINE */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-amber-300" />
            <h2 className="text-base font-bold text-white">
              SEC EDGAR 8-K Filings (Items 2.05 / 5.02 / 1.02)
            </h2>
          </div>

          {filings.length === 0 ? (
            <p className="text-xs font-mono text-zinc-500">
              No adverse Form 8-K restructuring or executive-departure filings
              recorded in the active lookback window.
            </p>
          ) : (
            <div className="space-y-3">
              {filings.map((f) => (
                <a
                  key={f.accession_no}
                  href={f.edgar_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-4 rounded-xl bg-[#0e0f13] border border-white/10 hover:border-amber-400/40 transition-colors"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-amber-300 font-bold">
                      {f.form_type} · Items {f.items.join(", ")}
                    </span>
                    <span className="text-zinc-500">{f.filing_date}</span>
                  </div>
                  {f.ai_summary ? (
                    <div className="mt-2 space-y-1.5">
                      <p className="text-xs text-zinc-200 leading-relaxed">
                        {f.ai_summary}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-zinc-400">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/10 border border-amber-400/30 text-amber-300">
                          AI Summary · Verify in SEC Filing ↗
                        </span>
                        {f.summary && f.summary !== f.ai_summary && (
                          <span className="text-zinc-500">{f.summary}</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    f.summary && (
                      <p className="text-xs text-zinc-300 mt-1.5">{f.summary}</p>
                    )
                  )}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-4">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-rose-400" />
            <h2 className="text-base font-bold text-white">
              WARN Layoff Notices (California &amp; Texas)
            </h2>
          </div>

          {warnNotices.length === 0 ? (
            <p className="text-xs font-mono text-zinc-500">
              No matched California or Texas WARN Act notices recorded in the
              active lookback window (WARN coverage currently includes
              California &amp; Texas).
            </p>
          ) : (
            <div className="space-y-3">
              {warnNotices.map((w) => (
                <div
                  key={w.notice_hash}
                  className="p-4 rounded-xl bg-[#0e0f13] border border-rose-500/25 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="text-rose-300 font-bold">
                      {w.state} WARN Notice
                      {w.city ? ` · ${w.city}` : ""}
                    </span>
                    <span className="text-zinc-500">{w.notice_date}</span>
                  </div>
                  <div className="text-xs text-zinc-300">
                    {w.employees_affected !== null
                      ? `${w.employees_affected} employees affected`
                      : "Headcount impact pending"}
                    {w.effective_date ? ` · Effective ${w.effective_date}` : ""}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* WAITLIST FOOTER */}
      <section className="rounded-2xl p-8 bg-[#15171e] border border-amber-400/25 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-2">
          <h2 className="text-xl font-bold text-white">
            Want alerts when {company.name} hiring changes?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Join the waitlist to be notified when our 30-day baseline completes
            and Pro watchlist alerts open.
          </p>
        </div>
        <div className="lg:col-span-5">
          <WeeklyDigestForm compact buttonLabel="Join the waitlist" />
        </div>
      </section>
    </main>
  );
}
