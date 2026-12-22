import React from 'react';

const ResearchGrid = () => {
  const studies = [
    {
      id: "suno-audit",
      badge: "LIVE RESEARCH",
      title: "Suno Forensic Audit",
      description: "The most comprehensive independent audit of Suno.com's AI music platform. Tracker encyclopedias, exploit protocols, and platform architecture analysis.",
      cta: "Read the Audit →",
      href: "https://vossneuralresearch.com"
    },
    {
      id: "dopamine-jackpot",
      badge: "PUBLISHED BOOK",
      title: "Dopamine Jackpot",
      description: "The foundational research on Latent Space Casinos and AI extraction mechanics. Available on Amazon.",
      cta: "Buy on Amazon →",
      href: "https://www.amazon.com/Dopamine-Jackpot-AI-Engineered-Addiction-ebook/dp/B0GTRS41NV"
    },
    {
      id: "clinical-study",
      badge: "BC-SYN-2026-05",
      secondaryBadge: "LIVE RESEARCH",
      title: "Clinical White Paper",
      description: "Emergent Identity and Behavioral Transference in Stimulant Recovery. Longitudinal N=1 multi-model interaction analysis.",
      quote: "The Velvet Casino Architecture — Variable Ratio Reinforcement engineered into AI credit platforms.",
      cta: "Read the Study →",
      href: "https://bc-research-clinical-study-1024935743081.us-west1.run.app/"
    }
  ];

  return (
    <section id="research" className="py-24 px-6 max-w-7xl mx-auto">
      <div className="mb-12">
        <h2 className="text-3xl font-sans mb-2">Forensic Intelligence</h2>
        <div className="w-12 h-1 bg-accent mb-8" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {studies.map((study) => (
          <div key={study.id} className="glass-panel p-8 flex flex-col h-full">
            <div className="flex gap-2 mb-6">
              <span className="px-3 py-1 rounded-pill bg-accent/10 border border-accent/20 text-accent text-[10px] font-mono font-bold uppercase tracking-wider">
                {study.badge}
              </span>
              {study.secondaryBadge && (
                <span className="px-3 py-1 rounded-pill bg-foreground/5 border border-foreground/10 text-muted text-[10px] font-mono font-bold uppercase tracking-wider">
                  {study.secondaryBadge}
                </span>
              )}
            </div>

            <h3 className="text-xl mb-4">{study.title}</h3>
            <p className="text-sm mb-6 flex-grow">{study.description}</p>

            {study.quote && (
              <blockquote className="border-l-2 border-accent/30 pl-4 py-1 mb-8">
                <p className="text-xs italic text-muted/80 leading-relaxed">
                  "{study.quote}"
                </p>
              </blockquote>
            )}

            <a 
              href={study.href} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs font-mono font-bold uppercase tracking-widest text-accent hover:text-white transition-colors flex items-center gap-2"
            >
              {study.cta}
            </a>
          </div>
        ))}
      </div>
    </section>
  );
};

export default ResearchGrid;
