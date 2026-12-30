import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { getServiceSupabase } from "@/lib/supabase";
import { verifyUnsubscribeToken } from "@/lib/unsubscribe";

export const metadata: Metadata = {
  title: "Unsubscribe",
  description: "One-click unsubscribe from BC Research email digests and alerts.",
};

export const dynamic = "force-dynamic";

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token.trim() : "";
  const email = token ? verifyUnsubscribeToken(token) : null;

  let state: "success" | "invalid" | "missing" | "error" = "missing";
  if (!token) {
    state = "missing";
  } else if (!email) {
    state = "invalid";
  } else if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    const sb = getServiceSupabase();
    const { error } = await sb
      .from("subscribers")
      .update({ status: "unsubscribed" })
      .eq("email", email);
    state = error ? "error" : "success";
  } else {
    state = "error";
  }

  return (
    <main className="max-w-xl mx-auto px-6 py-20 space-y-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-amber-300 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Radar
      </Link>

      <section className="rounded-2xl p-8 bg-[#15171e] border border-white/10 space-y-4">
        {state === "success" && (
          <>
            <div className="flex items-center gap-3 text-emerald-300">
              <CheckCircle2 className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-bold text-white">
                You Are Unsubscribed
              </h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              We have removed <span className="text-white font-mono">{email}</span>{" "}
              from all BC Research digests and alert emails. If you have an
              active paid Stripe subscription, you can also cancel billing at{" "}
              <Link href="/manage" className="text-amber-300 hover:underline">
                /manage
              </Link>
              .
            </p>
          </>
        )}

        {state === "missing" && (
          <>
            <div className="flex items-center gap-3 text-amber-300">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-bold text-white">
                One-Click Unsubscribe
              </h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Use the personalized unsubscribe link at the bottom of any BC
              Research email to stop messages immediately. Need help? Email{" "}
              <a
                href="mailto:contact@bcresearch.net"
                className="text-amber-300 hover:underline"
              >
                contact@bcresearch.net
              </a>
              .
            </p>
          </>
        )}

        {state === "invalid" && (
          <>
            <div className="flex items-center gap-3 text-rose-300">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-bold text-white">
                Invalid Unsubscribe Link
              </h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              This unsubscribe link is invalid or tampered with. Please use the
              link from your most recent email or contact{" "}
              <a
                href="mailto:contact@bcresearch.net"
                className="text-amber-300 hover:underline"
              >
                contact@bcresearch.net
              </a>
              .
            </p>
          </>
        )}

        {state === "error" && (
          <>
            <div className="flex items-center gap-3 text-rose-300">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h1 className="text-2xl font-bold text-white">
                Could Not Process Request
              </h1>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              We encountered a temporary error updating your preferences. Please
              retry in a moment or email{" "}
              <a
                href="mailto:contact@bcresearch.net"
                className="text-amber-300 hover:underline"
              >
                contact@bcresearch.net
              </a>
              .
            </p>
          </>
        )}
      </section>
    </main>
  );
}
