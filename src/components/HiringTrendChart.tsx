"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { JobSnapshotRow } from "@/lib/types";

export function HiringTrendChart({
  snapshots,
}: {
  snapshots: JobSnapshotRow[];
}) {
  if (snapshots.length < 2) {
    const baseline = snapshots[0];
    return (
      <div className="h-60 rounded-xl bg-[#0e0f13] border border-white/10 flex flex-col items-center justify-center text-center px-6 space-y-2.5">
        <div className="text-xs font-mono uppercase tracking-wider text-amber-300">
          {baseline
            ? `Day-1 Baseline Recorded (${baseline.snapshot_date})`
            : "Baseline Tracking Armed"}
        </div>
        {baseline ? (
          <div className="text-sm font-mono text-white">
            {baseline.total_open_roles} open roles indexed
            <span className="text-zinc-400">
              {" "}
              ({baseline.dept_breakdown?.engineering ?? 0} Eng ·{" "}
              {baseline.dept_breakdown?.sales_gtm ?? 0} Sales/GTM)
            </span>
          </div>
        ) : null}
        <p className="text-xs text-zinc-400 max-w-md">
          Daily ATS snapshots accumulate at 06:00 ET. Velocity curves render
          automatically once at least two daily snapshots are recorded.
        </p>
      </div>
    );
  }

  const data = snapshots.map((s) => ({
    date: s.snapshot_date.slice(5),
    total: s.total_open_roles,
    engineering: s.dept_breakdown?.engineering ?? 0,
    sales_gtm: s.dept_breakdown?.sales_gtm ?? 0,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="bcTotalFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#fbbf24" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(255,255,255,0.06)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            stroke="#71717a"
            tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
          />
          <YAxis
            stroke="#71717a"
            tick={{ fontSize: 11, fontFamily: "var(--font-mono)" }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#15171e",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "10px",
              fontSize: "12px",
              fontFamily: "var(--font-mono)",
            }}
          />
          <Area
            type="monotone"
            dataKey="total"
            name="Total Open Roles"
            stroke="#fbbf24"
            strokeWidth={2}
            fill="url(#bcTotalFill)"
          />
          <Area
            type="monotone"
            dataKey="engineering"
            name="Engineering"
            stroke="#34d399"
            strokeWidth={1.5}
            fill="none"
          />
          <Area
            type="monotone"
            dataKey="sales_gtm"
            name="Sales / GTM"
            stroke="#60a5fa"
            strokeWidth={1.5}
            fill="none"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
