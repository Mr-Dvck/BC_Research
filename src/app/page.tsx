import Link from "next/link";
import {
  Radar,
  FileSpreadsheet,
  Scale,
  TrendingDown,
  TrendingUp,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { getAllLatestSignals, getSignalMovers } from "@/lib/data";
import { CompanyLookupBar } from "@/components/CompanyLookupBar";
import { SignalBadge, RiskScorePill } from "@/components/SignalBadge";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export const revalidate = 300;

function formatDelta(val: number | null): string {
  if (val === null || val === undefined) return "—";
  return `${val > 0 ? "+" : ""}${val.toFixed(1)}%`;
}

export default async function HomePage() {
  const [allSignals, movers] = await Promise.all([
    getAllLatestSignals(),
    getSignalMovers(),
  ]);

  const searchable = allSignals.map((c) => ({
    slug: c.slug,
    name: c.name,
    ticker: c.ticker,
    sector: c.sector,
    ats_provider: c.ats_provider,
  }));

  return (
    <main className="max-w-6xl mx-auto px-6 py-14 space-y-20">
      {/* HERO + FREE BAIT LOOKUP TOOL */}
      <section className="space-y-8">
        <div className="space-y-5 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono uppercase tracking-widest text-amber-300">
            <Radar className="w-3.5 h-3.5" />
            <span>{movers.trackedCount}+ Tracked Companies</span>
            <span className="text-zinc-600">•</span>
            <span>ATS + SEC 8-K + WARN Act</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.06]">
            Spot Hiring Freezes &amp; Layoffs 60 Days Before the Press Release.
          </h1>

          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed">
            BC Research joins three public corporate data streams — daily ATS
            job-board velocity (Greenhouse, Lever, Ashby), SEC EDGAR Form 8-K
            restructuring filings, and State WARN Act notices — into one
            real-time <strong className="text-white">BC Signal Score</strong>.
          </p>
        </div>

        <CompanyLookupBar companies={searchable} />

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
          <span className="uppercase text-zinc-500">Quick inspect:</span>
          {["stripe", "datadog", "airbnb", "cloudflare", "coinbase", "openai"].map(
            (slug) => (
              <Link
                key={slug}
                href={`/company/${slug}`}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 transition-colors"
              >
                {slug}
              </Link>
            )
          )}
        </div>
      </section>

      {/* 3-SOURCE METHODOLOGY PROOF STRIP */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
              Source 01 · 0–65 pts
            </span>
          </div>
          <h2 className="text-base font-bold text-white">
            Public ATS Velocity &amp; Dept Freezes
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Daily snapshots of open headcount and Engineering vs. Sales/GTM
            department splits across Greenhouse, Lever, and Ashby public JSON
            feeds.
          </p>
        </div>

        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <Scale className="w-5 h-5 text-amber-300" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
              Source 02 · 0–20 pts
            </span>
          </div>
          <h2 className="text-base font-bold text-white">
            SEC EDGAR 8-K Restructuring Triggers
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Automated monitoring of official SEC Form 8-K Item 2.05 (exit and
            disposal costs), Item 5.02 (executive departures), and Item 1.02
            filings.
          </p>
        </div>

        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <ShieldCheck className="w-5 h-5 text-amber-300" />
            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
              Source 03 · 0–15 pts
            </span>
          </div>
          <h2 className="text-base font-bold text-white">
            State WARN Act Layoff Notices
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Cross-referenced public state labor department WARN filings matched
            deterministically against tracked corporate entities. Zero PII.
          </p>
        </div>
      </section>

      {/* LIVE SIGNAL MOVERS BOARD */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
              Live Cross-Source Telemetry
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Signal Movers Board
            </h2>
            <p className="text-sm text-zinc-400">
              Highest restructuring risk scores alongside the fastest-expanding
              hiring pipelines in our tracked universe.
            </p>
          </div>
          <Link
            href="/pricing"
            className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 hover:underline flex items-center gap-1"
          >
            Unlock Real-Time Watchlist Alerts
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top 10 Elevated Risk / Steepest Drops */}
          <div className="rounded-2xl bg-[#15171e] border border-white/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-white">
                  Highest Signal Risk / Contraction
                </h3>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                TOP 10
              </span>
            </div>

            <div className="divide-y divide-white/5">
              {movers.steepestDrops.map((c) => (
                <Link
                  key={c.slug}
                  href={`/company/${c.slug}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {c.name}
                      </span>
                      {c.ticker && (
                        <span className="text-[10px] font-mono text-zinc-400">
                          {c.ticker}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {c.sector} ·{" "}
                      {c.total_open_roles !== null
                        ? `${c.total_open_roles} open roles`
                        : `${c.ats_provider}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-zinc-400 hidden sm:inline">
                      30d: {formatDelta(c.delta_30d_pct)}
                    </span>
                    <RiskScorePill score={c.risk_score} />
                    <SignalBadge status={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Top 10 Fastest Expanding */}
          <div className="rounded-2xl bg-[#15171e] border border-white/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-white">
                  Fastest Expanding Pipelines
                </h3>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">
                TOP 10
              </span>
            </div>

            <div className="divide-y divide-white/5">
              {movers.fastestExpanding.map((c) => (
                <Link
                  key={c.slug}
                  href={`/company/${c.slug}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {c.name}
                      </span>
                      {c.ticker && (
                        <span className="text-[10px] font-mono text-zinc-400">
                          {c.ticker}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">
                      {c.sector} ·{" "}
                      {c.total_open_roles !== null
                        ? `${c.total_open_roles} open roles`
                        : `${c.ats_provider}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-emerald-300 hidden sm:inline">
                      30d: {formatDelta(c.delta_30d_pct)}
                    </span>
                    <RiskScorePill score={c.risk_score} />
                    <SignalBadge status={c.status} />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FREE MONDAY DIGEST CAPTURE */}
      <section className="rounded-2xl p-8 sm:p-10 bg-gradient-to-br from-[#15171e] to-[#11131a] border border-amber-400/25 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
            Free Monday Intelligence Brief
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Get the 5 Biggest Quiet Hiring Freezes Every Monday Morning.
          </h2>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Built for recruiters, B2B sales leaders, analysts, and operators.
            One concise email with the week&apos;s sharpest ATS req contractions,
            SEC 8-K Item 2.05 filings, and WARN Act triggers.
          </p>
        </div>
        <div className="lg:col-span-5">
          <WeeklyDigestForm />
        </div>
      </section>
    </main>
  );
}
