import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Billing Management Paused",
  description:
    "Paid plans and self-serve billing management are currently paused on BC Research.",
};

export default function ManagePage() {
  return (
    <main className="max-w-xl mx-auto px-6 py-16 space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-300 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Radar
      </Link>

      <header className="space-y-3">
        <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
          Temporarily Disabled
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Billing Management Is Currently Paused
        </h1>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Paid plans are paused while we collect our initial 30-day baseline, so
          billing management is currently disabled. Once paid plans launch,
          customers will manage or cancel through Stripe&apos;s hosted customer
          portal login link, which verifies your identity by email.
        </p>
      </header>

      <section className="rounded-2xl p-7 bg-[#15171e] border border-white/10 space-y-4">
        <p className="text-sm text-zinc-300 leading-relaxed">
          Questions about billing or email preferences? Reach us at{" "}
          <a
            href="mailto:contact@bcresearch.net"
            className="text-amber-300 hover:underline"
          >
            contact@bcresearch.net
          </a>
          .
        </p>
        <Link
          href="/"
          className="inline-flex items-center px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 font-mono text-xs font-bold uppercase tracking-wider text-white transition-colors"
        >
          Return to Radar
        </Link>
      </section>
    </main>
  );
}
