import Link from "next/link";
import { Activity } from "lucide-react";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0e0f13]/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 group">
          <span className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center font-mono text-xs font-bold text-amber-300 group-hover:bg-amber-400 group-hover:text-black transition-colors">
            BC
          </span>
          <div>
            <div className="text-sm font-bold tracking-wider uppercase text-white flex items-center gap-2">
              BC Research
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                <Activity className="w-2.5 h-2.5" />
                SIGNAL
              </span>
            </div>
            <div className="text-[10px] font-mono tracking-widest uppercase text-zinc-400">
              Cross-Source Corporate Intelligence
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-5 sm:gap-7 text-xs font-mono uppercase tracking-wider text-zinc-400">
          <Link href="/" className="hover:text-white transition-colors">
            Radar
          </Link>
          <Link href="/reports" className="hover:text-white transition-colors">
            Reports
          </Link>
          <Link href="/pricing" className="hover:text-white transition-colors">
            Pricing
          </Link>
          <Link
            href="/briefs"
            className="hidden sm:inline hover:text-white transition-colors"
          >
            Custom Briefs
          </Link>
          <Link
            href="/pricing"
            className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold transition-colors"
          >
            Pro Alerts
          </Link>
        </nav>
      </div>
    </header>
  );
}
