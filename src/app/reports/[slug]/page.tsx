import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { ArrowLeft } from "lucide-react";
import { getAllReports, getReportBySlug } from "@/lib/reports";
import { WeeklyDigestForm } from "@/components/WeeklyDigestForm";

export async function generateStaticParams() {
  return getAllReports().map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const report = getReportBySlug(slug);
  if (!report) return { title: "Report Not Found" };
  return {
    title: report.title,
    description: report.summary,
  };
}

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const report = getReportBySlug(slug);
  if (!report) notFound();

  return (
    <main className="max-w-3xl mx-auto px-6 py-14 space-y-10">
      <Link
        href="/reports"
        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-300 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        All Reports
      </Link>

      <header className="space-y-4 border-b border-white/10 pb-8">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
          <span className="text-amber-300 font-bold">{report.category}</span>
          <span>•</span>
          <span>{report.publishedAt}</span>
          <span>•</span>
          <span>{report.readingTime}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white leading-tight">
          {report.title}
        </h1>
        {report.subtitle && (
          <p className="text-base text-zinc-400 leading-relaxed">
            {report.subtitle}
          </p>
        )}
      </header>

      <article className="space-y-5 text-sm sm:text-base text-zinc-300 leading-relaxed [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_h2]:pt-4 [&_h3]:text-base [&_h3]:font-bold [&_h3]:text-amber-300 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5 [&_code]:font-mono [&_code]:text-amber-300 [&_code]:bg-white/5 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_strong]:text-white">
        <ReactMarkdown>{report.content}</ReactMarkdown>
      </article>

      <section className="rounded-2xl p-7 bg-[#15171e] border border-amber-400/25 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-white">
            Join the waitlist for digests &amp; alerts
          </h2>
          <p className="text-xs text-zinc-400">
            We&apos;ll notify you once our 30-day baseline completes and email
            digests launch.
          </p>
        </div>
        <WeeklyDigestForm buttonLabel="Join the waitlist" />
      </section>
    </main>
  );
}
