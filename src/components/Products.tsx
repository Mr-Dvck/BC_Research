import React, { useState } from 'react';

interface ProductItem {
  id: string;
  category: 'intel' | 'privacy' | 'system';
  badge: string;
  title: string;
  subtitle?: string;
  logo: string;
  description: string;
  features: string[];
  cta: string;
  status: string;
  link?: string;
}

const Products = () => {
  const [activeCategory, setActiveCategory] = useState<'all' | 'intel' | 'privacy' | 'system'>('all');

  const products: ProductItem[] = [
    {
      id: "people-search",
      category: "intel",
      badge: "FLAGSHIP OSINT",
      title: "Advanced People Search",
      subtitle: "AI Investigator & Skip-Trace Terminal",
      logo: "/assets/products/people_search_logo.jpg",
      description: "Institutional public record intelligence without the predatory $35/mo subscription traps. Instant 5-way cross-referencing (Phone, Name, Address, Email, Username), bulk CSV skip-tracing, and an integrated local AI Investigator HUD.",
      features: [
        "Instant Sub-Second Public Record Queries",
        "Carrier NPA/NXX & VoIP Trap Detection",
        "Neural AI Investigator Dossier Synthesis",
        "Bulk CSV Skip-Tracing (Up to 500 Leads)"
      ],
      cta: "Launch Terminal →",
      status: "Operational v1.0",
      link: "https://bcresearch.net/search"
    },
    {
      id: "identity-shield",
      category: "privacy",
      badge: "PRIVACY WEAPON",
      title: "Identity Shield",
      subtitle: "Data Broker Opt-Out & List Purger",
      logo: "/assets/products/sunoshield_logo.png",
      description: "The anti-data broker weapon. Automatically forces personal data removal across 150+ data broker databases (LexisNexis, Acxiom, Whitepages, Radaris, BeenVerified) and mass-unsubscribes junk marketing lists. No $200/yr subscriptions.",
      features: [
        "150+ Data Broker Directory Removals",
        "Automated CCPA / GDPR Opt-Out Directives",
        "One-Click Inbox Spam List Mass Unsubscribe",
        "Quarterly Re-Indexing & Verification Radar"
      ],
      cta: "Deploy Shield →",
      status: "In Development",
      link: "#"
    },
    {
      id: "system-core",
      category: "system",
      badge: "NEURAL PURGE",
      title: "System Core",
      subtitle: "AI System Cleaner & Latency Optimizer",
      logo: "/assets/products/bc_box_logo.png",
      description: "The CCleaner killer powered by local AI diagnostics. Sweeps hidden telemetry logs, browser tracker databases, and registry bloatware. The AI explains background processes in plain English so you reclaim CPU latency without adware nag-screens.",
      features: [
        "Zero-Adware High-Speed Cache & Telemetry Cleaner",
        "AI Diagnostic Process & Startup Audit",
        "Sub-Millisecond CPU Latency & Gaming Tuning",
        "Hardened Driver & Registry Residue Stripper"
      ],
      cta: "Explore Core →",
      status: "In Development",
      link: "#"
    },
    {
      id: "breach-sentinel",
      category: "intel",
      badge: "THREAT INTEL",
      title: "Breach Sentinel",
      subtitle: "Dark Web & Stealer Log Radar",
      logo: "/assets/products/bc_vault_logo.png",
      description: "Continuous surveillance of compromised credential dumps, stealer logs (RedLine, Lumma, Vidar), and darknet forums. Alerts you the second your email, phone, or password surfaces in the wild.",
      features: [
        "Infostealer Log & Combo List Surveillance",
        "Real-Time Darknet Leak Alerts",
        "Forensic Exposure Timeline Analysis",
        "One-Click Password & Domain Remediation"
      ],
      cta: "Initiate Recon →",
      status: "Private Beta",
      link: "#"
    },
    {
      id: "sunoshield",
      category: "privacy",
      badge: "ACTIVE v3.5.4",
      title: "SunoShield",
      subtitle: "Forensic Telemetry Stripper",
      logo: "/assets/products/sunoshield_logo.png",
      description: "Forensic remediation tool that neutralizes Suno's entire telemetry stack. Armed with the Scorched Earth Protocol to prevent undisclosed GPU-warping and extractive data harvesting.",
      features: [
        "Complete Telemetry & Beacon Neutralization",
        "Scorched Earth Artifact Purge",
        "Anti-Extractive Generation Armor",
        "Local DNS-Level Tracker Interception"
      ],
      cta: "Deploy Shield →",
      status: "Operational",
      link: "#"
    },
    {
      id: "bc-box",
      category: "system",
      badge: "LOCAL AI",
      title: "BC-B0X",
      subtitle: "Private Sovereign AI Command Center",
      logo: "/assets/products/bc_box_logo.png",
      description: "Private local AI command center. Orchestrate offline neural models and autonomous agents with local RAG knowledge bases, zero telemetry, and zero cloud lock-in.",
      features: [
        "100% Offline Local Neural Orchestration",
        "Multi-Provider Hybrid Fallback (OpenRouter/Local)",
        "Zero Cloud Extraction Loops",
        "Hardware-Accelerated Token Streaming"
      ],
      cta: "Initialize B0X →",
      status: "Early Access",
      link: "#"
    },
    {
      id: "bc-vault",
      category: "privacy",
      badge: "ENCRYPTED",
      title: "BC Vault",
      subtitle: "Hardened Forensic Asset Matrix",
      logo: "/assets/products/bc_vault_logo.png",
      description: "Industrial-grade encrypted storage for forensic assets, API keys, and sensitive archives. Built for operators requiring absolute cryptographic data sovereignty.",
      features: [
        "AES-256-GCM Zero-Knowledge Key Storage",
        "Air-Gapped Forensic Archive Export",
        "Monotonic Nonce & Session Lock",
        "Hardware Security Token Interfacing"
      ],
      cta: "Secure Assets →",
      status: "Production Ready",
      link: "#"
    }
  ];

  const filteredProducts = activeCategory === 'all' 
    ? products 
    : products.filter(p => p.category === activeCategory);

  return (
    <section className="py-24 px-6 max-w-7xl mx-auto min-h-full flex flex-col justify-center">
      {/* Header */}
      <div className="mb-12 border-l-4 border-accent pl-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-4xl font-sans font-bold uppercase tracking-tight mb-2">Operational Fleet</h2>
          <p className="text-[10px] font-mono text-accent uppercase tracking-widest">Digital Sovereignty, OSINT Intelligence & Tactical Remediation</p>
        </div>

        {/* Filter Pills */}
        <div className="flex gap-2">
          {(['all', 'intel', 'privacy', 'system'] as const).map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-1.5 text-[10px] font-mono uppercase tracking-wider rounded-sm transition-all border ${
                activeCategory === cat
                  ? 'bg-accent text-white border-accent shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                  : 'bg-surface/30 text-muted border-border hover:border-accent/40 hover:text-white'
              }`}
            >
              {cat === 'all' ? 'All Weapons' : cat === 'intel' ? 'OSINT & Intel' : cat === 'privacy' ? 'Privacy Defense' : 'System Tuning'}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {filteredProducts.map((product) => (
          <div 
            key={product.id} 
            className="group relative glass-panel p-0 overflow-hidden bg-surface/20 flex flex-col hover:border-accent/50 transition-all duration-500 border border-border"
          >
            {/* Top Status Bar */}
            <div className="bg-white/5 px-6 py-3 border-b border-border flex justify-between items-center">
              <span className="text-[9px] font-mono font-bold text-accent uppercase tracking-widest">{product.badge}</span>
              <span className="text-[9px] font-mono text-muted uppercase tracking-widest">{product.status}</span>
            </div>

            {/* Product Logo / Visual */}
            <div className="aspect-video bg-black/40 flex items-center justify-center p-8 border-b border-border group-hover:bg-black/60 transition-colors relative overflow-hidden">
              <div className="absolute inset-0 bg-accent/5 opacity-0 group-hover:opacity-100 transition-opacity blur-2xl" />
              <img 
                src={product.logo} 
                alt={product.title} 
                className="w-28 h-28 object-contain z-10 group-hover:scale-110 transition-transform duration-700 rounded-lg shadow-lg" 
              />
            </div>

            {/* Content */}
            <div className="p-8 flex-grow flex flex-col justify-between">
              <div>
                <h3 className="text-2xl font-sans font-bold mb-1 uppercase tracking-tight group-hover:text-accent transition-colors">
                  {product.title}
                </h3>
                {product.subtitle && (
                  <div className="text-[10px] font-mono text-accent/80 uppercase tracking-widest mb-4">
                    {product.subtitle}
                  </div>
                )}
                <p className="text-xs text-muted leading-relaxed mb-6">
                  {product.description}
                </p>

                {/* Tactical Features List */}
                <div className="space-y-2 mb-8 border-t border-border/50 pt-4">
                  {product.features.map((feat, idx) => (
                    <div key={idx} className="flex items-center gap-2 text-[11px] font-mono text-zinc-300">
                      <span className="text-accent text-xs">▹</span>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Button */}
              <button 
                onClick={() => {
                  if (product.link && product.link !== '#') {
                    window.open(product.link, '_blank');
                  }
                }}
                className="w-full py-3.5 bg-accent text-white text-[10px] font-mono font-bold uppercase tracking-[0.2em] hover:brightness-110 hover:shadow-[0_0_20px_rgba(37,99,235,0.4)] transition-all rounded-sm flex items-center justify-center gap-2"
              >
                <span>{product.cta}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default Products;
