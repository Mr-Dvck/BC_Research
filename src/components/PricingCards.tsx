"use client";

import { useState } from "react";
import { Check, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

const PLANS = [
  {
    id: "FREE" as const,
    name: "Free Radar",
    price: "$0",
    cadence: "/month",
    tagline: "Public lookups & weekly summary",
    cta: "Use Free Radar",
    highlight: false,
    features: [
      "Unlimited lookups across 400+ tracked companies",
      "On-demand Greenhouse / Lever / Ashby live board check",
      "30-day open roles velocity chart",
      "Monday morning Hiring-Freeze Digest email",
    ],
  },
  {
    id: "PRO" as const,
    name: "Pro Alerts",
    price: "$49",
    cadence: "/month",
    tagline: "For recruiters, B2B sales, & active analysts",
    cta: "Start Pro Alerts",
    highlight: true,
    features: [
      "Instant email alerts for up to 25 watched companies",
      "Triggered on >15% 14d req drops, SEC 8-K 2.05, or WARN",
      "Full 90-day department breakdown (Eng vs. Sales/GTM)",
      "CSV export of daily derived BC Signal Scores",
    ],
  },
  {
    id: "TEAM" as const,
    name: "Team / Desk",
    price: "$149",
    cadence: "/month",
    tagline: "For funds, recruiting agencies, & GTM desks",
    cta: "Start Team / Desk",
    highlight: false,
    features: [
      "Unlimited company watchlists & custom drop thresholds",
      "Slack & Webhook real-time alert delivery",
      "Full JSON API access to daily derived signal scores",
      "Priority onboarding for custom private/public companies",
    ],
  },
];

export function PricingCards({
  checkoutStatus,
  checkoutTier,
}: {
  checkoutStatus?: string;
  checkoutTier?: string;
}) {
  const [email, setEmail] = useState("");
  const [loadingTier, setLoadingTier] = useState<"PRO" | "TEAM" | null>(null);
  const [error, setError] = useState("");

  async function startCheckout(tier: "PRO" | "TEAM") {
    setLoadingTier(tier);
    setError("");
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tier,
          email: email.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error || "Unable to open Stripe Checkout.");
        setLoadingTier(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Network error while initializing Stripe Checkout.");
      setLoadingTier(null);
    }
  }

  return (
    <div className="space-y-6">
      {checkoutStatus === "success" && (
        <div className="rounded-xl p-4 bg-emerald-500/10 border border-emerald-500/35 flex items-center gap-3 text-sm text-emerald-300 font-mono">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>
            Subscription confirmed ({checkoutTier || "PRO"}). Your watchlist
            alerts are now active.
          </span>
        </div>
      )}

      {checkoutStatus === "canceled" && (
        <div className="rounded-xl p-4 bg-amber-500/10 border border-amber-500/35 text-xs text-amber-300 font-mono">
          Checkout was canceled — no charge was made.
        </div>
      )}

      {error && (
        <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs font-mono text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="max-w-md">
        <label className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-1.5">
          Work Email (optional — pre-fills Stripe Checkout)
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="analyst@firm.com"
          className="w-full px-4 py-2.5 rounded-xl bg-[#15171e] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {PLANS.map((plan) => (
          <div
            key={plan.id}
            className={`rounded-2xl p-7 flex flex-col justify-between space-y-6 border ${
              plan.highlight
                ? "bg-[#171923] border-amber-400/50 shadow-[0_0_40px_rgba(251,191,36,0.08)]"
                : "bg-[#15171e] border-white/10"
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">{plan.name}</h2>
                {plan.highlight && (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300">
                    Most Popular
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-mono font-bold text-white">
                  {plan.price}
                </span>
                <span className="text-xs font-mono text-zinc-400">
                  {plan.cadence}
                </span>
              </div>

              <p className="text-xs text-zinc-400">{plan.tagline}</p>

              <ul className="space-y-2.5 pt-2 border-t border-white/10 text-xs text-zinc-300">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            {plan.id === "FREE" ? (
              <a
                href="/"
                className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-center font-mono text-xs font-bold uppercase tracking-wider text-white transition-colors"
              >
                {plan.cta}
              </a>
            ) : (
              <button
                type="button"
                disabled={loadingTier !== null}
                onClick={() => startCheckout(plan.id)}
                className={`w-full py-3 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                  plan.highlight
                    ? "bg-amber-400 hover:bg-amber-300 text-black"
                    : "bg-white text-black hover:bg-zinc-200"
                }`}
              >
                {loadingTier === plan.id ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Opening Stripe...
                  </>
                ) : (
                  plan.cta
                )}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
