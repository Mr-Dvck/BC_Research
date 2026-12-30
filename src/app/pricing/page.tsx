import type { Metadata } from "next";
import Link from "next/link";
import { PricingCards } from "@/components/PricingCards";

export const metadata: Metadata = {
  title: "Pricing — Pro Watchlist Alerts & Team API",
  description:
    "Subscribe to real-time corporate hiring-freeze, SEC 8-K restructuring, and State WARN Act alerts. Cancel anytime.",
};

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; tier?: string }>;
}) {
  const sp = await searchParams;

  return (
    <main className="max-w-6xl mx-auto px-6 py-14 space-y-12">
      <header className="space-y-4 max-w-2xl">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          Simple B2B Intelligence Pricing
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">
          Pay for the Signal, Never Raw Scraping.
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Start free on the live radar. Upgrade to Pro or Team for automated
          watchlist alerts, full department breakdowns, and derived-signal API
          access. Cancel anytime in Stripe.
        </p>
      </header>

      <PricingCards checkoutStatus={sp.checkout} checkoutTier={sp.tier} />

      <section className="rounded-2xl p-8 bg-[#15171e] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-white">
            Need a one-off Deep Diligence Dossier?
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Commission a single-company dossier ($750) or full sector &amp;
            competitor intelligence brief ($2,500) delivered in 72 hours.
          </p>
        </div>
        <Link
          href="/briefs"
          className="px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-mono text-xs font-bold uppercase tracking-wider text-amber-300 shrink-0 transition-colors"
        >
          Request Custom Brief →
        </Link>
      </section>
    </main>
  );
}
