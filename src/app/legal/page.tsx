import React from 'react';
import Link from 'next/link';

export default function LegalPage() {
  return (
    <main className="min-h-screen bg-background p-6 md:p-24 flex flex-col items-center">
      <div className="max-w-3xl w-full">
        <Link href="/" className="text-[10px] font-mono text-accent uppercase tracking-widest hover:text-white transition-colors mb-12 block">
          ← Back to Hub
        </Link>

        <header className="mb-16">
          <div className="text-[10px] font-mono text-accent uppercase tracking-[0.3em] mb-4">Enterprise Division</div>
          <h1 className="text-4xl font-sans font-bold tracking-tight mb-6">Forensic Intelligence Services</h1>
          <p className="text-muted leading-relaxed italic">
            Independent forensic audit and platform architecture analysis for legal professionals and enterprise clients.
          </p>
        </header>

        <section className="space-y-12">
          <div className="glass-panel p-8">
            <h2 className="text-xl font-sans mb-6">Available Intelligence Packages</h2>
            <ul className="space-y-6">
              {[
                { title: "Platform Audit Reports", desc: "Detailed breakdown of extraction mechanics, tracker stacks, and hardware exploitation." },
                { title: "Notice of Violation Drafting", desc: "Technical supporting evidence for CT SB 1295 and biometric data misuse claims." },
                { title: "Expert Analysis Briefs", desc: "Clinical and technical synthesis for high-ticket mass tort litigation." }
              ].map((item) => (
                <li key={item.title}>
                  <div className="text-foreground font-semibold mb-1">{item.title}</div>
                  <div className="text-sm text-muted">{item.desc}</div>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-panel p-8 bg-accent/[0.02]">
            <h2 className="text-xl font-sans mb-8">Consultation Intake</h2>
            <form className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <input type="text" placeholder="Name" className="bg-white/5 border border-border rounded-sm p-3 text-sm focus:border-accent outline-none" />
                <input type="text" placeholder="Organization" className="bg-white/5 border border-border rounded-sm p-3 text-sm focus:border-accent outline-none" />
              </div>
              <input type="email" placeholder="Professional Email" className="w-full bg-white/5 border border-border rounded-sm p-3 text-sm focus:border-accent outline-none" />
              <textarea placeholder="Inquiry Details" rows={4} className="w-full bg-white/5 border border-border rounded-sm p-3 text-sm focus:border-accent outline-none resize-none"></textarea>
              <button className="w-full py-4 bg-accent text-white text-[11px] font-mono font-bold uppercase tracking-widest hover:brightness-110 transition-all">
                Submit Forensic Inquiry
              </button>
            </form>
          </div>
        </section>
      </div>

      <footer className="mt-24 text-[9px] font-mono text-muted/40 uppercase tracking-widest text-center">
        Confidentiality Guaranteed | Secured via VNR Protocol 2.2
      </footer>
    </main>
  );
}
