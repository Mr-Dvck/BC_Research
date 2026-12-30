"use client";

import { useState } from "react";
import { CreditCard, Loader2, AlertCircle } from "lucide-react";

export function ManageSubscriptionForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(
          data.error || "Could not locate a billing profile for that email."
        );
        setLoading(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Network error while opening Stripe Billing Portal.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="billing-email"
          className="block text-[11px] font-mono uppercase tracking-wider text-zinc-400"
        >
          Billing Email Address
        </label>
        <input
          id="billing-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Opening Stripe Billing Portal...
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4" />
            Open Stripe Billing Portal
          </>
        )}
      </button>

      {error && (
        <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs font-mono text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </form>
  );
}
