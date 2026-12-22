"use client";

import React, { useState } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, Lock } from 'lucide-react';

const BCTrax = () => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTrack, setActiveTrack] = useState({
    title: "Not My Fault",
    artist: "CyberGod",
    status: "RELEASED",
    cover: "/assets/albums/poor_impulse_control.jpg",
    duration: "3:42"
  });

  const poorImpulseTracks = [
    { id: '01', title: "Not My Fault", date: "2025-04-20", duration: "3:42", status: "RELEASED" },
    { id: '02', title: "Again and Again", date: "2025-04-20", duration: "4:15", status: "RELEASED" },
    { id: '03', title: "Bad Request (version)", date: "2025-04-20", duration: "3:58", status: "RELEASED" },
    { id: '04', title: "Bass", date: "2025-04-20", duration: "3:20", status: "RELEASED" },
    { id: '05', title: "boysnightout (reworked)", date: "2025-04-20", duration: "4:05", status: "RELEASED" },
    { id: '06', title: "brazen bull", date: "2025-04-20", duration: "3:50", status: "RELEASED" },
    { id: '07', title: "Audit Anthem (feat. ElevenLabs own AI)", date: "2025-04-20", duration: "4:45", status: "RELEASED" },
    { id: '08', title: "Columbia (Not a Cool Place To Live)", date: "2025-04-20", duration: "3:30", status: "RELEASED" },
    { id: '09', title: "Echoes of the Soul", date: "2025-04-20", duration: "4:12", status: "RELEASED" },
    { id: '10', title: "Fuck U Up", date: "2025-04-20", duration: "3:45", status: "RELEASED" },
    { id: '11', title: "The Slenderman Band", date: "2025-04-20", duration: "4:00", status: "RELEASED" },
    { id: '12', title: "Fuck U Up (alt version)", date: "2025-04-20", duration: "3:45", status: "RELEASED" },
    { id: '13', title: "Certified", date: "2025-04-20", duration: "4:10", status: "RELEASED" },
    { id: '14', title: "South Carolina State Fair", date: "2025-04-20", duration: "3:55", status: "RELEASED" },
    { id: '15', title: "Live Grenade (Remastered)", date: "2025-04-20", duration: "4:20", status: "RELEASED" },
    { id: '16', title: "Without", date: "2025-04-20", duration: "3:40", status: "RELEASED" },
    { id: '17', title: "LTD. Dan", date: "2025-04-20", duration: "3:50", status: "RELEASED" },
    { id: '18', title: "Cigars at the Hospital (smoking)", date: "2025-04-20", duration: "4:15", status: "RELEASED" },
  ];

  return (
    <section id="music" className="py-20 px-6 max-w-7xl mx-auto h-full flex flex-col gap-8">
      {/* Header */}
      <div className="flex justify-between items-end border-b border-border pb-8">
        <div>
          <h2 className="text-4xl font-sans font-bold uppercase tracking-tighter">BC Trax</h2>
          <p className="text-[10px] font-mono text-accent uppercase tracking-widest mt-2">Industrial Forensics & Creative Intelligence</p>
        </div>
        <div className="flex gap-4">
          <div className="text-right">
             <div className="text-xs font-bold text-white uppercase tracking-widest">DuckTronikz</div>
             <div className="text-[9px] font-mono text-muted uppercase">Legacy Discography</div>
          </div>
          <div className="w-[1px] h-8 bg-border" />
          <div className="text-right">
             <div className="text-xs font-bold text-accent uppercase tracking-widest">CyberGod</div>
             <div className="text-[9px] font-mono text-muted uppercase">Active Production</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 flex-1">
        {/* Left: CyberGod Focus & The Vault */}
        <div className="lg:col-span-8 space-y-12">
          {/* CyberGod Flagship Tracks */}
          <div className="glass-panel p-0 overflow-hidden bg-surface/20">
            <div className="bg-white/5 px-6 py-4 border-b border-border flex justify-between items-center">
              <span className="text-[10px] font-mono font-bold text-accent uppercase tracking-[0.2em]">CyberGod — Production Queue</span>
              <span className="text-[9px] font-mono text-muted uppercase tracking-widest">Album: Poor Impulse Control</span>
            </div>
            <div className="divide-y divide-border/50 max-h-[500px] overflow-y-auto custom-scrollbar">
              {poorImpulseTracks.map((track) => (
                <div 
                  key={track.id} 
                  onClick={() => setActiveTrack({ ...track, artist: "CyberGod", cover: "/assets/albums/poor_impulse_control.jpg" })}
                  className={`flex items-center justify-between px-6 py-4 hover:bg-white/[0.02] group cursor-pointer transition-colors ${activeTrack.title === track.title ? 'bg-accent/5 border-l-2 border-accent' : ''}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-8 h-8 flex items-center justify-center">
                      {activeTrack.title === track.title && isPlaying ? (
                        <Pause size={14} className="text-accent" />
                      ) : (
                        <Play size={14} className="text-muted group-hover:text-accent transition-colors" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-sans font-medium text-foreground">{track.title}</h4>
                      {track.status === 'VAULT' && (
                        <span className="text-[9px] font-mono text-accent uppercase tracking-widest">Vault Exclusive</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <span className="text-[10px] font-mono text-muted/60">{track.date}</span>
                    <span className="text-[10px] font-mono text-muted">{track.duration}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* DuckTronikz Vault Link */}
          <div className="flex items-center gap-8 p-8 glass-panel bg-white/[0.02]">
            <div className="w-32 h-32 flex-shrink-0 border border-border overflow-hidden rounded-sm shadow-xl">
              <img src="/assets/albums/cybergod_vault_cover.png" alt="DuckTronikz Discography" className="w-full h-full object-cover" />
            </div>
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-sans font-bold uppercase tracking-tight">DuckTronikz Discography</h3>
                <p className="text-[10px] font-mono text-muted uppercase tracking-widest">The Complete Legacy Vault (2025-2026)</p>
              </div>
              <p className="text-xs text-muted leading-relaxed">
                All legacy tracks from the DuckTronikz era are consolidated here. Over 50+ masters encompassing the 'Meth Duck' and 'D.AI' archives.
              </p>
              <button className="flex items-center gap-2 text-[10px] font-mono font-bold text-accent uppercase tracking-widest hover:text-white transition-colors">
                <Lock size={12} /> Unlock Legacy Archives
              </button>
            </div>
          </div>
        </div>

        {/* Right: Media Player */}
        <div className="lg:col-span-4">
          <div className="glass-panel p-8 bg-black/40 border-accent/20 sticky top-24">
            <div className="aspect-square bg-black mb-8 rounded-sm overflow-hidden border border-border shadow-2xl relative group">
              <img src={activeTrack.cover} alt="Now Playing" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent flex flex-col justify-end p-6">
                <span className="text-[9px] font-mono text-accent uppercase tracking-[0.3em] mb-1">{activeTrack.artist}</span>
                <h3 className="text-xl font-sans font-bold text-white uppercase tracking-tight">{activeTrack.title}</h3>
              </div>
            </div>

            {/* Waveform Visualization */}
            <div className="h-16 w-full bg-white/5 rounded-sm mb-8 flex items-center justify-center overflow-hidden gap-[2px]">
              {[...Array(40)].map((_, i) => (
                <div 
                  key={i} 
                  className={`w-1 bg-accent/40 rounded-full ${isPlaying ? 'animate-pulse' : ''}`} 
                  style={{ 
                    height: `${Math.random() * 80 + 20}%`,
                    animationDelay: `${i * 0.05}s`
                  }} 
                />
              ))}
            </div>

            {/* Transport Controls */}
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between">
                <button className="text-muted hover:text-white transition-colors"><SkipBack size={20} /></button>
                <button 
                  onClick={() => setIsPlaying(!isPlaying)}
                  className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                  {isPlaying ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
                </button>
                <button className="text-muted hover:text-white transition-colors"><SkipForward size={20} /></button>
              </div>

              <div className="space-y-2">
                <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-accent w-1/3 shadow-[0_0_8px_rgba(37,99,235,0.6)]" />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-muted uppercase tracking-widest">
                  <span>01:12</span>
                  <span>{activeTrack.duration}</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4">
                <div className="flex items-center gap-4 text-muted">
                  <Volume2 size={16} />
                  <div className="h-[2px] w-24 bg-white/10 rounded-full">
                    <div className="h-full bg-white/40 w-2/3" />
                  </div>
                </div>
                <div className="text-[10px] font-mono text-accent uppercase tracking-widest font-bold">CyberGod Vault Access</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BCTrax;
