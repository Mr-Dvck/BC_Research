import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import { getAllReports } from "@/lib/reports";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export const metadata: Metadata = {
  title: "Data Breakdowns & Field Reports",
  description:
    "Methodology notes and cross-source corporate tracking reports joining public ATS job boards, SEC EDGAR 8-K filings, and California & Texas WARN Act notices.",
};

export default function ReportsIndexPage() {
  const reports = getAllReports();

  return (
    <main className="max-w-5xl mx-auto px-6 py-14 space-y-14">
      <header className="space-y-4 max-w-2xl">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          BC Research Field Reports
        </div>
        <h1 className="text-3xl sm:text-5xl font-bold text-white tracking-tight">
          Cross-Source Data Breakdowns
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
          Public methodology notes and findings from our daily tracking of 400+
          tech and public companies across ATS boards, SEC EDGAR, and California
          &amp; Texas WARN filings.
        </p>
      </header>

      <div className="space-y-6">
        {reports.map((report) => (
          <article
            key={report.slug}
            className="rounded-2xl p-6 sm:p-8 bg-[#15171e] border border-white/10 hover:border-amber-400/35 transition-colors space-y-4"
          >
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              <span className="text-amber-300 font-bold">{report.category}</span>
              <span>•</span>
              <span>{report.publishedAt}</span>
              <span>•</span>
              <span>{report.readingTime}</span>
            </div>

            <Link href={`/reports/${report.slug}`} className="block group">
              <h2 className="text-xl sm:text-2xl font-bold text-white group-hover:text-amber-300 transition-colors">
                {report.title}
              </h2>
            </Link>

            <p className="text-sm text-zinc-400 leading-relaxed">
              {report.summary}
            </p>

            {report.keyFindings.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {report.keyFindings.map((kf, idx) => (
                  <li
                    key={idx}
                    className="text-xs font-mono text-zinc-300 bg-[#0e0f13] border border-white/10 rounded-lg px-3 py-2 flex items-start gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                    <span>{kf}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-2">
              <Link
                href={`/reports/${report.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-amber-300 hover:underline"
              >
                Read Full Breakdown
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </article>
        ))}
      </div>

      <section className="rounded-2xl p-8 bg-[#15171e] border border-amber-400/25 space-y-4">
        <h2 className="text-xl font-bold text-white">
          Join the waitlist for upcoming reports
        </h2>
        <WeeklyDigestForm buttonLabel="Join the waitlist" />
      </section>
    </main>
  );
}
