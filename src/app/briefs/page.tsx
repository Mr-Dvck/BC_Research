import type { Metadata } from "next";
import { BriefInquiryForm } from "@/components/BriefInquiryForm";
import { FileSearch, Layers } from "lucide-react";

export const metadata: Metadata = {
  title: "Custom Diligence Briefs & Research",
  description:
    "Commission bespoke cross-source corporate intelligence dossiers ($750–$2,500) for M&A diligence, executive recruiting, equity research, and journalism.",
};

export default function BriefsPage() {
  return (
    <main className="max-w-5xl mx-auto px-6 py-14 space-y-12">
      <header className="space-y-4 max-w-2xl">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          Bespoke Corporate Intelligence
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">
          Custom Diligence Briefs
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          One-off, high-signal executive briefings built exclusively from public
          corporate &amp; government filings (ATS hiring trajectories, SEC EDGAR
          filings, WARN notices, Wayback pricing/positioning diffs). Zero
          subscription commitment.
        </p>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <FileSearch className="w-5 h-5 text-amber-300" />
            <span className="text-lg font-mono font-bold text-white">$750</span>
          </div>
          <h2 className="text-lg font-bold text-white">
            Single-Company Deep Dossier
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            72-hour turnaround. Full department hiring breakdown, historical
            Wayback careers/pricing diffs, SEC 8-K/10-Q restructuring extraction,
            WARN history, and executive risk synthesis delivered as PDF + JSON.
          </p>
        </div>

        <div className="rounded-2xl p-6 bg-[#15171e] border border-amber-400/35 space-y-3">
          <div className="flex items-center justify-between">
            <Layers className="w-5 h-5 text-amber-300" />
            <span className="text-lg font-mono font-bold text-amber-300">
              $2,500
            </span>
          </div>
          <h2 className="text-lg font-bold text-white">
            Sector &amp; Competitor Intelligence Brief
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Cross-company benchmark across 5–15 peers in a target vertical.
            Identifies which competitors are quietly freezing R&amp;D, shifting
            GTM spend, or approaching restructuring. Ideal for VCs, M&amp;A, and
            recruiting firms.
          </p>
        </div>
      </section>

      <section className="rounded-2xl p-7 sm:p-9 bg-[#15171e] border border-white/10 space-y-6">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-white">Request a Brief</h2>
          <p className="text-xs text-zinc-400">
            Confidential intake. We review scope within 1 business day and send
            a Stripe invoice before work begins.
          </p>
        </div>
        <BriefInquiryForm />
      </section>
    </main>
  );
}
