import React from 'react';

interface HeroProps {
  onNavigate: (view: string) => void;
}

const Hero = ({ onNavigate }: HeroProps) => {
  return (
    <section className="min-h-screen flex flex-col items-center justify-center text-center px-6 relative overflow-hidden">
      <div className="max-w-5xl z-10 my-auto">
        {/* Top Badges */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-accent/30 bg-accent/10 mb-8 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
          <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-accent font-bold">
            Digital Sovereignty & Security Fleet Active
          </span>
        </div>

        {/* Headline */}
        <h1 className="text-6xl sm:text-7xl md:text-8xl font-sans font-extrabold tracking-tightest mb-4 uppercase drop-shadow-[0_0_35px_rgba(37,99,235,0.25)]">
          BC Research
        </h1>
        <p className="text-lg md:text-2xl font-sans text-white mb-2 max-w-3xl mx-auto font-bold italic tracking-tight">
          "I don't review AI platforms. I autopsy them."
        </p>
        <p className="text-[11px] font-mono text-muted uppercase tracking-[0.25em] mb-10 max-w-xl mx-auto">
          Tactical OSINT Intelligence • Automated Data Broker Removal • Neural PC Optimization • Forensic Countermeasures
        </p>

        {/* Quick Nav Action Hub */}
        <div className="flex flex-wrap items-center justify-center gap-3 max-w-2xl mx-auto mb-12">
          <button
            onClick={() => onNavigate('products')}
            className="px-6 py-3.5 bg-accent text-white text-[11px] font-mono font-bold uppercase tracking-[0.2em] rounded-sm hover:brightness-110 shadow-[0_0_20px_rgba(37,99,235,0.4)] transition-all flex items-center gap-2"
          >
            <span>Operational Products</span>
            <span>→</span>
          </button>

          <button
            onClick={() => onNavigate('audits')}
            className="px-6 py-3.5 bg-surface/40 border border-border text-white text-[11px] font-mono font-bold uppercase tracking-[0.2em] rounded-sm hover:border-accent/50 hover:bg-surface/70 transition-all"
          >
            Forensic Audits
          </button>

          <button
            onClick={() => onNavigate('chat')}
            className="px-6 py-3.5 bg-surface/40 border border-border text-white text-[11px] font-mono font-bold uppercase tracking-[0.2em] rounded-sm hover:border-accent/50 hover:bg-surface/70 transition-all"
          >
            AI Command Guide
          </button>
        </div>

        {/* Author Signature */}
        <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-[0.2em]">
          Engineered & Led by Tim BC • Founder, BC Research
        </div>
      </div>

      {/* Down indicator */}
      <button 
        onClick={() => onNavigate('products')}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 opacity-50 hover:opacity-100 transition-opacity cursor-pointer"
      >
        <span className="text-[9px] font-mono uppercase tracking-[0.2em] text-muted">Inspect Fleet</span>
        <div className="w-[1px] h-8 bg-gradient-to-b from-accent to-transparent" />
      </button>
    </section>
  );
};

export default Hero;
