import type { Metadata } from "next";
import { PricingCards } from "@/components/PricingCards";

export const metadata: Metadata = {
  title: "Pricing & Waitlist",
  description:
    "BC Research Signal is currently free while we collect our initial 30-day baseline across public ATS job boards, SEC EDGAR 8-K filings, and California & Texas WARN notices. Join the Pro waitlist.",
};

export default function PricingPage() {
  return (
    <main className="max-w-5xl mx-auto px-6 py-14 space-y-12">
      <header className="space-y-4 max-w-2xl">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          Early Access &amp; Waitlist
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">
          Free While We Build Our 30-Day Baseline.
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Paid subscriptions are paused until every tracked company has at least
          30 days of daily ATS snapshots and full email delivery is live. Use
          the public radar for free today or join the waitlist for Pro Alerts.
        </p>
      </header>

      <PricingCards />
    </main>
  );
}
