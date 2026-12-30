import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export const metadata: Metadata = {
  title: "Research Briefs — Waitlist",
  description:
    "Custom research briefs are temporarily paused while BC Research completes its initial 30-day data baseline. Join the waitlist.",
};

export default function BriefsPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-14 space-y-10">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-300 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Radar
      </Link>

      <header className="space-y-4">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          Temporarily Paused
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Custom Research Briefs Are Currently Paused
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          We have paused paid research engagements while we collect our initial
          30-day historical baseline across ATS job boards, SEC EDGAR 8-K
          filings, and New York WARN layoff notices. Join the waitlist below to
          hear when research briefs reopen.
        </p>
      </header>

      <section className="rounded-2xl p-7 bg-[#15171e] border border-amber-400/25 space-y-4">
        <h2 className="text-lg font-bold text-white">Join the waitlist</h2>
        <WeeklyDigestForm buttonLabel="Join the waitlist" />
      </section>
    </main>
  );
}
