import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ManageSubscriptionForm } from "@/components/ManageSubscriptionForm";

export const metadata: Metadata = {
  title: "Manage or Cancel Subscription",
  description:
    "Self-serve Stripe billing portal to cancel, downgrade, view invoices, or update your payment method for BC Research Signal.",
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
          Self-Serve Billing
        </div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Manage or Cancel Subscription
        </h1>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Enter your billing email to open your Stripe Billing Portal, where you
          can cancel anytime, downgrade, view invoices, or update your payment
          method.
        </p>
      </header>

      <section className="rounded-2xl p-7 bg-[#15171e] border border-white/10 space-y-5">
        <ManageSubscriptionForm />
        <p className="text-xs text-zinc-500 leading-relaxed">
          Only looking to stop email digests or watchlist alerts? Use the
          one-click unsubscribe link at the bottom of any email or write to{" "}
          <a
            href="mailto:contact@bcresearch.net"
            className="text-amber-300 hover:underline"
          >
            contact@bcresearch.net
          </a>
          .
        </p>
      </section>
    </main>
  );
}
