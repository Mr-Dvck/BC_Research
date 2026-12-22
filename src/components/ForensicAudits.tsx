"use client";

import React from 'react';
import ReactMarkdown from 'react-markdown';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Search, Shield, Zap, FileText } from 'lucide-react';

const audits = [
  {
    id: "suno-audit",
    title: "Suno.com: Tracker Stack Analysis",
    date: "March 2026",
    status: "CRITICAL",
    finding: "Identified 71+ undisclosed trackers. hCaptcha utilized for undisclosed crypto-mining telemetry. Variable reward mechanics identical to slot machine loops.",
    icon: Search
  },
  {
    id: "elevenlabs-audit",
    title: "ElevenLabs: Exploit Protocol",
    date: "April 2026",
    status: "MONITORED",
    finding: "Non-consensual voice fingerprinting risk identified. Remediation protocols established for high-authority biometric protection.",
    icon: Shield
  },
  {
    id: "vnr-behavioral",
    title: "Voss Neural: Behavioral study v2.2",
    date: "May 2026",
    status: "STABLE",
    finding: "Mapping the 'Dopamine Jackpot' in generative AI. Established the Inverse Workflow Protocol (IWP) for recovery populations.",
    icon: Zap
  }
];

const studyContent = `
**Document ID:** VNR-TR-2026-03  
**Subject:** The Velvet Casino: Extractive Digital Architectures  
**Research Body:** Voss Neural Research LLC  

---

## Forensic Analysis: The Generation Loop
Our autopsy of modern generative platforms reveals a "Scorched Earth" approach to user attention:
- **Latent Space Gambling:** The generation process uses variable-ratio reinforcement to maintain "High-Arousal" states.
- **Monetized Friction:** Intentional latency and "Failed" generations used to drive credit purchasing and engagement duration.
- **The hCaptcha Cascade:** Telemetry evidence of browser-level resource hijacking (GPU) during verification challenges.

## Remediation: The Voss Protocol
BC Research has established the **SunoShield** and **BC-B0X** architectures to counteract these extraction loops. Sovereignty is restored through local model orchestration and telemetry-neutralization layers.
`;

const data = [
  { time: 0, stimulant: 0, ai: 0 },
  { time: 1, stimulant: 0.8, ai: 0.1 },
  { time: 2, stimulant: 3.5, ai: 0.5 },
  { time: 3, stimulant: 1.5, ai: 0.2 },
  { time: 4, stimulant: 0.8, ai: 0.8 },
  { time: 5, stimulant: 0.5, ai: 0.3 },
  { time: 6, stimulant: 0.3, ai: 0.8 },
  { time: 7, stimulant: 0.1, ai: 0.4 },
  { time: 8, stimulant: 0, ai: 0.8 },
  { time: 9, stimulant: 0, ai: 0.4 },
];

const ForensicAudits = () => {
  return (
    <section className="py-24 px-6 max-w-7xl mx-auto h-full flex flex-col">
      <div className="mb-16 border-l-4 border-accent pl-8 flex justify-between items-end">
        <div>
          <h2 className="text-4xl font-sans font-bold uppercase tracking-tight mb-2">Forensic Audits</h2>
          <p className="text-[10px] font-mono text-accent uppercase tracking-widest">Voss Neural Research | Operational findings & Autopsies</p>
        </div>
        <div className="text-right">
          <span className="text-[10px] font-mono text-muted uppercase tracking-widest block">Institutional Authority</span>
          <span className="text-xs font-sans font-bold text-white uppercase">VNR Verified</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 flex-1 items-start">
        {/* Left: Audit Feed */}
        <div className="lg:col-span-4 space-y-4">
          <h3 className="text-[10px] font-mono font-bold text-muted uppercase tracking-[0.3em] mb-6">Active Investigations</h3>
          {audits.map((audit) => (
            <div key={audit.id} className="glass-panel p-6 bg-white/[0.02] hover:bg-white/[0.04] transition-all cursor-pointer group">
              <div className="flex justify-between items-start mb-4">
                <div className="w-8 h-8 rounded-sm bg-accent/10 flex items-center justify-center group-hover:bg-accent/20 transition-colors">
                  <audit.icon size={16} className="text-accent" />
                </div>
                <span className={`text-[8px] font-mono font-bold px-2 py-0.5 rounded-pill ${
                  audit.status === 'CRITICAL' ? 'bg-red-500/20 text-red-500 border border-red-500/30' : 'bg-accent/20 text-accent border border-accent/30'
                }`}>
                  {audit.status}
                </span>
              </div>
              <h4 className="text-sm font-sans font-bold text-white uppercase tracking-tight mb-2">{audit.title}</h4>
              <p className="text-[11px] text-muted leading-relaxed line-clamp-3 mb-4">{audit.finding}</p>
              <div className="flex justify-between items-center text-[9px] font-mono text-muted/60">
                <span>{audit.date}</span>
                <span className="group-hover:text-accent transition-colors">ACCESS FILE →</span>
              </div>
            </div>
          ))}
          
          <button className="w-full py-4 border border-border border-dashed text-[10px] font-mono text-muted uppercase tracking-widest hover:border-accent hover:text-accent transition-all">
            Unlock Full Archive (VNR-ACCESS-KEY Required)
          </button>
        </div>

        {/* Center: Detailed Case Study */}
        <div className="lg:col-span-8 flex flex-col gap-8">
          <div className="glass-panel p-10 bg-surface/20 border-accent/10">
            <div className="flex items-center gap-3 mb-8">
              <FileText size={18} className="text-accent" />
              <span className="text-[10px] font-mono font-bold text-accent uppercase tracking-[0.3em]">Institutional Case Study</span>
            </div>
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown>{studyContent}</ReactMarkdown>
            </div>
          </div>

          {/* Bottom Data Row */}
          <div className="glass-panel p-8 bg-black/40">
            <div className="flex justify-between items-center mb-8">
              <h3 className="text-sm font-mono text-accent uppercase tracking-widest">Comparative Behavioral Data (VNR v2.2)</h3>
              <div className="flex gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500" />
                  <span className="text-[9px] font-mono text-muted uppercase">Stimulant Load</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-accent" />
                  <span className="text-[9px] font-mono text-muted uppercase">AI Reward Spikes</span>
                </div>
              </div>
            </div>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="time" hide />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#1c1c1e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}
                    itemStyle={{ fontSize: '10px', textTransform: 'uppercase' }}
                  />
                  <Line type="monotone" dataKey="stimulant" stroke="#ef4444" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="ai" stroke="#2563eb" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ForensicAudits;
