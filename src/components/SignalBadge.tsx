import type { SignalStatus } from "@/lib/types";

const STATUS_STYLES: Record<
  SignalStatus,
  { label: string; classes: string }
> = {
  EXPANDING: {
    label: "EXPANDING",
    classes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  },
  STABLE: {
    label: "STABLE",
    classes: "bg-zinc-500/15 text-zinc-300 border-zinc-500/35",
  },
  FREEZE_WATCH: {
    label: "FREEZE WATCH",
    classes: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  },
  HIGH_RISK: {
    label: "HIGH RISK",
    classes: "bg-rose-500/15 text-rose-300 border-rose-500/40",
  },
};

export function SignalBadge({
  status,
  hasBaseline30d = false,
}: {
  status: SignalStatus | null;
  hasBaseline30d?: boolean;
}) {
  if (!hasBaseline30d || !status) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider bg-white/5 text-zinc-400 border-white/15">
        Collecting data
      </span>
    );
  }
  const style = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase tracking-wider ${style.classes}`}
    >
      {style.label}
    </span>
  );
}

export function RiskScorePill({
  score,
  hasBaseline30d = false,
}: {
  score: number | null;
  hasBaseline30d?: boolean;
}) {
  if (!hasBaseline30d || score === null || score === undefined) {
    return (
      <span className="font-mono text-xs text-zinc-400">Collecting data</span>
    );
  }
  const color =
    score >= 60
      ? "text-rose-400"
      : score >= 30
        ? "text-amber-300"
        : "text-emerald-300";
  return (
    <span className={`font-mono text-sm font-bold ${color}`}>
      {score}
      <span className="text-[10px] text-zinc-500">/100</span>
    </span>
  );
}
