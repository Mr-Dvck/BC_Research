"use client";

import React from 'react';

const About = () => {
  return (
    <section className="py-24 px-6 max-w-6xl mx-auto h-full flex flex-col justify-center">
      <div className="mb-16 text-center">
        <h2 className="text-4xl font-sans font-bold mb-4 uppercase tracking-tight">Institutional Profile</h2>
        <div className="w-12 h-1 bg-accent mx-auto" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-16 items-start">
        {/* Profile Image & Quick Stats */}
        <div className="lg:col-span-2 space-y-8">
          <div className="relative group">
            <div className="absolute -inset-1 bg-accent/20 rounded-sm blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
            <div className="relative aspect-[3/4] border border-border overflow-hidden rounded-sm bg-black">
              <img 
                src="/assets/tim_bc_headshot.jpg" 
                alt="Tim B.C."
                className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-700"
              />
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 glass-panel bg-white/[0.02] border-border/50 text-center">
              <div className="text-2xl font-mono text-white mb-1">V2.2</div>
              <div className="text-[8px] font-mono text-muted uppercase tracking-widest">Protocol Version</div>
            </div>
            <div className="p-4 glass-panel bg-white/[0.02] border-border/50 text-center">
              <div className="text-2xl font-mono text-white mb-1">2026</div>
              <div className="text-[8px] font-mono text-muted uppercase tracking-widest">Grant Roadmap</div>
            </div>
          </div>
        </div>

        {/* The Narrative */}
        <div className="lg:col-span-3 space-y-8">
          <div className="space-y-2">
            <h3 className="text-2xl font-sans font-bold text-white leading-tight italic border-l-4 border-accent pl-6 py-1">
              "I don't review AI platforms. I autopsy them."
            </h3>
            <p className="text-[10px] font-mono text-accent uppercase tracking-[0.3em] pl-7">Lead Forensic Auditor | Behavioral Researcher</p>
          </div>
          
          <div className="space-y-6 text-sm text-muted leading-relaxed font-light">
            <p>
              As an independent forensic auditor and behavioral researcher, my work sits at a precise intersection: generative AI architecture and the dopaminergic reward systems these platforms are deliberately engineered to exploit. What most users experience as friction, confusion, or compulsion — I document as mechanism. The Velvet Casino. Variable ratio extraction loops. Attention harvesting built into the products millions of people use daily.
            </p>
            <p>
              My research isn't academic. It's operational. BC Research publishes high-authority audits, exploit protocols, and clinical white papers that legal professionals, platform engineers, and serious AI operators actually use. 
            </p>
            <p>
              When the research identifies a threat, I build the tool to neutralize it — <span className="text-white font-medium">SunoShield</span> defeats Suno's entire telemetry stack at the browser kernel level without breaking the site. <span className="text-white font-medium">BC-B0X</span> is my local AI command center, built because no off-the-shelf solution was good enough. These aren't side projects. They're the natural output of someone who can't look at a broken system without fixing it.
            </p>
            <p>
              On the production side, <span className="text-accent font-bold uppercase tracking-tight">CyberGod</span> is the creative arm — industrial AI music that treats the machine as an instrument, not a shortcut.
            </p>
            <p className="text-white font-medium pt-4 uppercase tracking-widest text-[11px]">
              The lab is always open. The findings are always publishable.
            </p>
          </div>

          <div className="pt-8 flex gap-6">
            <button className="px-6 py-3 bg-accent text-white text-[10px] font-mono font-bold uppercase tracking-widest hover:brightness-110 transition-all rounded-sm shadow-lg shadow-accent/20">
              Request Forensic Audit
            </button>
            <button className="px-6 py-3 glass-panel border-white/10 text-white text-[10px] font-mono font-bold uppercase tracking-widest hover:bg-white/5 transition-all rounded-sm">
              View White Papers
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default About;
