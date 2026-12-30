"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export function PricingCards() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* FREE RADAR */}
      <div className="rounded-2xl p-7 flex flex-col justify-between space-y-6 border bg-[#15171e] border-white/10">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Free Radar</h2>
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
              Available Now
            </span>
          </div>

          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-mono font-bold text-white">$0</span>
            <span className="text-xs font-mono text-zinc-400">/month</span>
          </div>

          <p className="text-xs text-zinc-400">
            Public lookups while we accumulate our initial 30-day baseline
          </p>

          <ul className="space-y-2.5 pt-2 border-t border-white/10 text-xs text-zinc-300">
            {[
              "Public lookups across 400+ tracked companies",
              "On-demand Greenhouse, Lever, and Ashby board lookup",
              "Daily ATS open-role snapshots and SEC EDGAR 8-K filings",
              "California & Texas WARN Act layoff notice matching",
            ].map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link
          href="/"
          className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-center font-mono text-xs font-bold uppercase tracking-wider text-white transition-colors"
        >
          Open Free Radar
        </Link>
      </div>

      {/* PRO ALERTS WAITLIST */}
      <div className="rounded-2xl p-7 flex flex-col justify-between space-y-6 border bg-[#171923] border-amber-400/40">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Pro Alerts</h2>
            <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300">
              Waitlist Open
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold text-white">
              Paid sales paused
            </span>
          </div>

          <p className="text-xs text-zinc-400">
            We are not accepting payments until we have 30 days of historical
            snapshots and verified email delivery. Join the waitlist to be
            notified when Pro opens.
          </p>

          <ul className="space-y-2.5 pt-2 border-t border-white/10 text-xs text-zinc-300">
            {[
              "Daily email alerts for up to 25 watched companies",
              "Triggered on >=15% 14-day role drops, SEC 8-K Item 2.05, or CA/TX WARN",
              "90-day department breakdowns (Engineering vs. Sales/GTM)",
              "CSV export of daily derived BC Signal Scores",
            ].map((f) => (
              <li key={f} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <WeeklyDigestForm
          compact
          buttonLabel="Join the waitlist"
          placeholder="you@company.com"
        />
      </div>
    </div>
  );
}
