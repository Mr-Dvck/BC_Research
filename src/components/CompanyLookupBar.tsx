"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Loader2, ArrowRight, Globe, AlertCircle } from "lucide-react";
import type { LiveCheckResult } from "@/lib/types";
import { SignalBadge } from "@/components/SignalBadge";

export interface SearchableCompany {
  slug: string;
  name: string;
  ticker: string | null;
  sector: string;
  ats_provider: string;
}

export function CompanyLookupBar({
  companies,
}: {
  companies: SearchableCompany[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [liveResult, setLiveResult] = useState<LiveCheckResult | null>(null);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.includes("http") || q.includes("/")) return [];
    return companies
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.slug.includes(q) ||
          (c.ticker && c.ticker.toLowerCase().includes(q))
      )
      .slice(0, 6);
  }, [query, companies]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    // Direct match to a tracked company -> jump straight to programmatic SEO profile
    const exact = companies.find(
      (c) =>
        c.slug === trimmed.toLowerCase() ||
        c.name.toLowerCase() === trimmed.toLowerCase() ||
        (c.ticker && c.ticker.toLowerCase() === trimmed.toLowerCase())
    );
    if (exact) {
      router.push(`/company/${exact.slug}`);
      return;
    }

    setLoading(true);
    setError("");
    setLiveResult(null);

    try {
      const res = await fetch(
        `/api/check?q=${encodeURIComponent(trimmed)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            "No public Greenhouse, Lever, or Ashby board found for that input."
        );
        return;
      }
      setLiveResult(data as LiveCheckResult);
    } catch {
      setError("Network error while querying public ATS board.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 w-full">
      <form onSubmit={handleSubmit} className="relative">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setError("");
              }}
              placeholder="Search Stripe, Datadog, DDOG... or paste a Greenhouse / Lever / Ashby URL"
              aria-label="Search tracked company or paste public ATS careers URL"
              className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-[#15171e] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
            />

            {suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-[#15171e] border border-white/15 shadow-2xl overflow-hidden z-30">
                {suggestions.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/company/${c.slug}`}
                    className="flex items-center justify-between px-4 py-2.5 hover:bg-white/5 border-b border-white/5 last:border-b-0 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-medium text-white">
                        {c.name}
                      </span>
                      {c.ticker && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-amber-300">
                          {c.ticker}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {c.sector} · {c.ats_provider}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking ATS...
              </>
            ) : (
              <>
                Check Pulse
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs font-mono text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {liveResult && (
        <div className="rounded-2xl p-6 bg-[#15171e] border border-amber-400/35 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-amber-300" />
                <h3 className="text-lg font-bold text-white">
                  {liveResult.company.name}
                </h3>
                <SignalBadge status={liveResult.status ?? null} />
              </div>
              <div className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider">
                Live {liveResult.company.ats_provider} Feed · Slug:{" "}
                {liveResult.company.ats_slug}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[10px] font-mono uppercase text-zinc-400">
                  Live Open Roles
                </div>
                <div className="text-2xl font-mono font-bold text-white">
                  {liveResult.total_open_roles}
                </div>
              </div>
              {liveResult.company.tracked && (
                <Link
                  href={`/company/${liveResult.company.slug}`}
                  className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-mono font-bold text-amber-300"
                >
                  Full Profile →
                </Link>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(
              [
                ["Engineering", liveResult.dept_breakdown.engineering],
                ["Sales / GTM", liveResult.dept_breakdown.sales_gtm],
                ["Product", liveResult.dept_breakdown.product],
                ["Ops / G&A", liveResult.dept_breakdown.ops],
                ["Other", liveResult.dept_breakdown.other],
              ] as const
            ).map(([label, count]) => (
              <div
                key={label}
                className="rounded-xl p-3 bg-[#0e0f13] border border-white/10"
              >
                <div className="text-[10px] font-mono uppercase text-zinc-400">
                  {label}
                </div>
                <div className="text-lg font-mono font-bold text-white mt-0.5">
                  {count}
                </div>
              </div>
            ))}
          </div>

          {liveResult.top_locations.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span className="uppercase text-zinc-500">Top Hubs:</span>
              {liveResult.top_locations.slice(0, 5).map((loc) => (
                <span
                  key={loc.location}
                  className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300"
                >
                  {loc.location} ({loc.count})
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
