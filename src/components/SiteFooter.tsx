import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0a0b0e] mt-20">
      <div className="max-w-6xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs">
        <div className="space-y-2.5">
          <div className="font-mono font-bold uppercase tracking-wider text-white">
            BC Research Signal
          </div>
          <p className="text-zinc-400 leading-relaxed">
            Independent cross-source corporate tracking joining public ATS job
            boards (Greenhouse, Lever, Ashby), SEC EDGAR 8-K filings, and
            California &amp; Texas WARN Act notices. Zero login walls, zero
            personal data.
          </p>
        </div>

        <div className="space-y-2 font-mono">
          <div className="uppercase tracking-wider text-zinc-300 font-bold">
            Platform
          </div>
          <ul className="space-y-1.5 text-zinc-400">
            <li>
              <Link href="/" className="hover:text-amber-300 transition-colors">
                Hiring-Freeze Radar
              </Link>
            </li>
            <li>
              <Link
                href="/reports"
                className="hover:text-amber-300 transition-colors"
              >
                Data Breakdowns &amp; Reports
              </Link>
            </li>
            <li>
              <Link
                href="/pricing"
                className="hover:text-amber-300 transition-colors"
              >
                Pricing &amp; Pro Waitlist
              </Link>
            </li>
            <li>
              <Link
                href="/manage"
                className="hover:text-amber-300 transition-colors"
              >
                Manage Subscription
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2 font-mono">
          <div className="uppercase tracking-wider text-zinc-300 font-bold">
            Compliance &amp; Contact
          </div>
          <p className="text-zinc-400 leading-relaxed">
            100% public corporate &amp; government filings. Informational
            analytics only — not investment or legal advice.
          </p>
          <div className="pt-1 text-zinc-400">
            <a
              href="mailto:contact@bcresearch.net"
              className="hover:text-amber-300 transition-colors"
            >
              contact@bcresearch.net
            </a>
          </div>
        </div>
      </div>

      <div className="border-t border-white/5 py-5 text-center text-[11px] font-mono text-zinc-500">
        © {new Date().getFullYear()} BC Research • bcresearch.net • All signals
        derived from public corporate sources
      </div>
    </footer>
  );
}
