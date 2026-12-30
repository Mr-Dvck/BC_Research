"use client";

import { useState } from "react";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

export function BriefInquiryForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [targetCompany, setTargetCompany] = useState("");
  const [budgetTier, setBudgetTier] = useState<
    "750_single_dossier" | "2500_sector_brief"
  >("750_single_dossier");
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          organization,
          target_company: targetCompany,
          budget_tier: budgetTier,
          details,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus("error");
        setMessage(data.error || "Could not submit brief inquiry.");
        return;
      }
      setStatus("success");
      setMessage(
        data.message || "Inquiry received. We will follow up within 1 business day."
      );
      setName("");
      setEmail("");
      setOrganization("");
      setTargetCompany("");
      setDetails("");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-mono uppercase text-zinc-400">
            Your Name *
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Jordan Vance"
            className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[11px] font-mono uppercase text-zinc-400">
            Work Email *
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jordan@firm.com"
            className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-mono uppercase text-zinc-400">
            Firm / Organization
          </label>
          <input
            type="text"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="VC Fund, Recruiting Desk, Law Firm..."
            className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[11px] font-mono uppercase text-zinc-400">
            Target Company or Sector *
          </label>
          <input
            type="text"
            required
            value={targetCompany}
            onChange={(e) => setTargetCompany(e.target.value)}
            placeholder="e.g., Series B Cybersecurity / Acme Corp"
            className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-mono uppercase text-zinc-400">
          Intelligence Package *
        </label>
        <select
          value={budgetTier}
          onChange={(e) =>
            setBudgetTier(
              e.target.value as "750_single_dossier" | "2500_sector_brief"
            )
          }
          className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60"
        >
          <option value="750_single_dossier">
            $750 — Single-Company Deep Diligence Dossier (72h turnaround)
          </option>
          <option value="2500_sector_brief">
            $2,500 — Sector &amp; Competitor Intelligence Brief (5–15 companies)
          </option>
        </select>
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-mono uppercase text-zinc-400">
          Key Questions &amp; Decision Context *
        </label>
        <textarea
          required
          rows={4}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="What decision are you making? (M&A diligence, recruiting outreach, competitive benchmark, investment thesis...)"
          className="w-full px-4 py-3 rounded-xl bg-[#0e0f13] border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400/60 resize-none"
        />
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="w-full py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {status === "loading" ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Submitting Inquiry...
          </>
        ) : (
          "Submit Diligence Brief Request"
        )}
      </button>

      {status === "success" && (
        <div className="rounded-xl p-4 bg-emerald-500/10 border border-emerald-500/35 flex items-center gap-2.5 text-xs font-mono text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {status === "error" && (
        <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs font-mono text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
    </form>
  );
}
