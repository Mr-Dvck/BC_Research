"use client";

import { useState } from "react";
import { Mail, CheckCircle2, AlertCircle } from "lucide-react";

export function WeeklyDigestForm({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error || "Could not subscribe. Please try again.");
        return;
      }
      setStatus("success");
      setMessage(
        data.message || "You're in. Watch your inbox every Monday morning."
      );
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 w-full">
      <div
        className={`flex flex-col ${compact ? "sm:flex-row" : "sm:flex-row"} gap-2.5`}
      >
        <div className="relative flex-1">
          <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            aria-label="Work email for Monday Hiring-Freeze Digest"
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
          />
        </div>
        <button
          type="submit"
          disabled={status === "loading"}
          className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-mono text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer"
        >
          {status === "loading" ? "Subscribing..." : "Get Free Digest"}
        </button>
      </div>

      {status === "success" && (
        <div className="flex items-center gap-2 text-xs text-emerald-300 font-mono">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {status === "error" && (
        <div className="flex items-center gap-2 text-xs text-rose-300 font-mono">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </form>
  );
}
