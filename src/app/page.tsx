import React from "react";

const FONTS = [
  {
    name: "VelvetGroove",
    category: "70s Retro Groovy Display",
    image: "/showcase/velvetgroove.png",
    uses: "Cricut, Merch, Posters, Stickers, Canva",
    price: "$7.99 – $14",
  },
  {
    name: "RoastPress",
    category: "Vintage Letterpress Woodblock",
    image: "/showcase/roastpress.png",
    uses: "Coffee Brands, Craft Packaging, Signage",
    price: "$8.99 – $16",
  },
  {
    name: "TurboChrome",
    category: "80s Synthwave / Art Deco Inline",
    image: "/showcase/turbochrome.png",
    uses: "Album Art, Neon Tees, Retro Posters",
    price: "$8.99 – $16",
  },
  {
    name: "IronSpur",
    category: "Outlaw Western Tuscan Slab",
    image: "/showcase/ironspur.png",
    uses: "Apparel, Smokehouse / BBQ, Patches",
    price: "$7.99 – $14",
  },
  {
    name: "BoomPop",
    category: "Chunky Comic & Thumbnail Pop",
    image: "/showcase/boompop.png",
    uses: "YouTube Thumbnails, Gaming, Kids Books",
    price: "$6.99 – $12",
  },
  {
    name: "CryptRot",
    category: "Dripping Woodcut Horror Display",
    image: "/showcase/cryptrot.png",
    uses: "Indie Horror Games, Halloween, Cover Art",
    price: "$7.99 – $14",
  },
];

const PRINTS = [
  {
    name: "Modern Desk Studio Bundle (5 SKUs)",
    spec: "STL + 3MF • Watertight • Support-Free FDM • Z=0.0 Aligned",
    image: "/showcase/planter_3d.png",
    desc: "Parametric modular organizer trays (3×2 and 2×1), twisted fluted planter with drainage, diamond-wave pen cup, and 6-slot snap-retention cable comb.",
    cta: "View on Cults3D (DvckCoder)",
    href: "https://cults3d.com/en/users/DvckCoder/creations",
  },
  {
    name: "Stealth Crypto Docks V2",
    spec: "STL + STEP • B-Rep Manifold • Support-Free FDM",
    image: "/showcase/crypto_dock_3d.png",
    desc: "Cyber-brutalist 45° hardware wallet stand (Ledger, Trezor, Keystone) with peaked rear USB-C channel and hidden 40mm weighted base lid, paired with the Cold-Storage Display Altar.",
    cta: "View on Cults3D (DvckCoder)",
    href: "https://cults3d.com/en/users/DvckCoder/creations",
  },
];

const BOOKS = [
  {
    title: "Reminiscence Large-Print Word Search for Seniors & Memory Care",
    spec: "8.5 × 11 in • 96 Pages • Paperback • Horizontal & Vertical Only",
    desc: "Dignified, zero-frustration large-print puzzles paired with 120 gentle reminiscence conversation prompts crafted for seniors, families, and memory care caregivers.",
  },
  {
    title: "The Low-Friction ADHD 90-Day Reset",
    spec: "8.5 × 11 in • 120 Pages • Undated Paperback • Includes Bad Brain Day Pages",
    desc: "A practical, zero-guilt undated 90-day reset workbook built for executive-dysfunction days, featuring 90 daily low-friction spreads, 13 weekly resets, and 6 Bad Brain Day emergency pages.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0e0f13] text-[#f4f4f5]">
      {/* TOP BAR */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0e0f13]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center font-mono text-xs font-bold text-amber-300">
              BC
            </span>
            <div>
              <div className="text-sm font-bold tracking-wider uppercase text-white">
                BC Research
              </div>
              <div className="text-[10px] font-mono tracking-widest uppercase text-zinc-400">
                Foundry &amp; Design Studio
              </div>
            </div>
          </a>

          <nav className="hidden sm:flex items-center gap-6 text-xs font-mono uppercase tracking-wider text-zinc-400">
            <a href="#foundry" className="hover:text-white transition-colors">
              Type Foundry
            </a>
            <a href="#3d" className="hover:text-white transition-colors">
              3D Design
            </a>
            <a href="#publishing" className="hover:text-white transition-colors">
              Publishing
            </a>
            <a href="#audio" className="hover:text-white transition-colors">
              Audio
            </a>
            <a
              href="https://bcresearch.gumroad.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-bold transition-colors"
            >
              Storefront ↗
            </a>
          </nav>
        </div>
      </header>

      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-6 py-16 space-y-24">
        {/* HERO */}
        <section className="space-y-6 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] font-mono uppercase tracking-widest text-amber-300">
            <span>BC Research Studio</span>
            <span className="text-zinc-600">•</span>
            <span>bcresearch.net</span>
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-[1.08]">
            Commercial Type Foundry, Parametric 3D &amp; Independent Publishing.
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 leading-relaxed">
            BC Research builds retail-ready digital products engineered for designers, makers,
            indie studios, and everyday readers — every release verified through automated QA
            for commercial licensing, crisp vector outlines, and support-free printability.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href="#foundry"
              className="px-5 py-2.5 rounded-xl bg-white text-black font-mono text-xs font-bold uppercase tracking-wider hover:bg-zinc-200 transition-colors"
            >
              Explore Font Portfolio
            </a>
            <a
              href="https://bcresearch.gumroad.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white font-mono text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-colors"
            >
              Gumroad Catalog ↗
            </a>
            <a
              href="https://cults3d.com/en/users/DvckCoder/creations"
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white font-mono text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-colors"
            >
              Cults3D (DvckCoder) ↗
            </a>
          </div>
        </section>

        {/* TYPE FOUNDRY PORTFOLIO */}
        <section id="foundry" className="space-y-8 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
                01 // BC Research Foundry
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Display Typeface Portfolio
              </h2>
              <p className="text-sm text-zinc-400">
                Full A–Z, a–z, 0–9 &amp; punctuation in installable <code className="text-zinc-200">.OTF</code> +{" "}
                <code className="text-zinc-200">.TTF</code> formats. Built on Apache-2.0 open geometry for clean commercial licensing.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-mono shrink-0">
              <a
                href="https://bcresearch.gumroad.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 hover:bg-amber-400 hover:text-black transition-colors"
              >
                6-Font Mega Bundle ↗
              </a>
              <a
                href="https://www.dafont.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-300 hover:text-white transition-colors"
              >
                DaFont Demos (mrdvck) ↗
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {FONTS.map((font) => (
              <article
                key={font.name}
                className="rounded-2xl overflow-hidden bg-[#15171e] border border-white/10 hover:border-white/25 transition-all flex flex-col"
              >
                <div className="aspect-video bg-black border-b border-white/10 overflow-hidden">
                  <img
                    src={font.image}
                    alt={`${font.name} — ${font.category} Specimen Sheet`}
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    loading="lazy"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-white">{font.name}</h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white/5 border border-white/10 text-amber-300">
                        {font.price}
                      </span>
                    </div>
                    <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">
                      {font.category}
                    </p>
                    <p className="text-xs text-zinc-400 pt-1">
                      <span className="text-zinc-300 font-medium">Ideal for:</span> {font.uses}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-white/10 text-[11px] font-mono text-zinc-400">
                    <span>OTF + TTF • Commercial License</span>
                    <a
                      href="https://bcresearch.gumroad.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-300 hover:underline font-bold"
                    >
                      License Pack ↗
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* PARAMETRIC 3D DESIGN */}
        <section id="3d" className="space-y-8 scroll-mt-24">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
                02 // Parametric 3D Design (DvckCoder)
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Support-Free Printable Bundles
              </h2>
              <p className="text-sm text-zinc-400">
                Engineered with B-Rep &amp; exact manifold CSG geometry. Every STL and 3MF is verified watertight and flat-aligned at Z = 0.0 mm.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-mono shrink-0">
              <a
                href="https://cults3d.com/en/users/DvckCoder/creations"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-200 hover:text-white transition-colors"
              >
                Cults3D ↗
              </a>
              <a
                href="https://makerworld.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-200 hover:text-white transition-colors"
              >
                MakerWorld ↗
              </a>
              <a
                href="https://www.printables.com"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-200 hover:text-white transition-colors"
              >
                Printables ↗
              </a>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PRINTS.map((p) => (
              <article
                key={p.name}
                className="rounded-2xl overflow-hidden bg-[#15171e] border border-white/10 hover:border-white/25 transition-all flex flex-col"
              >
                <div className="aspect-video bg-[#0f1218] border-b border-white/10 overflow-hidden">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono text-amber-300 uppercase tracking-wider">
                      {p.spec}
                    </div>
                    <h3 className="text-lg font-bold text-white">{p.name}</h3>
                    <p className="text-sm text-zinc-400 leading-relaxed">{p.desc}</p>
                  </div>
                  <div className="pt-3 border-t border-white/10">
                    <a
                      href={p.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300 hover:underline"
                    >
                      {p.cta} ↗
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SPECIALTY PUBLISHING (AMAZON KDP) */}
        <section id="publishing" className="space-y-8 scroll-mt-24">
          <div className="border-b border-white/10 pb-5 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
              03 // BC Research Publishing
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Print Activity Books &amp; Practical Workbooks
            </h2>
            <p className="text-sm text-zinc-400">
              Published exclusively in high-contrast paperback editions on Amazon under the BC Research imprint.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {BOOKS.map((book) => (
              <article
                key={book.title}
                className="rounded-2xl p-6 bg-[#15171e] border border-white/10 space-y-3"
              >
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300">
                  {book.spec}
                </div>
                <h3 className="text-lg font-bold text-white leading-snug">{book.title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{book.desc}</p>
                <div className="pt-2 text-xs font-mono text-zinc-300">
                  Available in Paperback on{" "}
                  <a
                    href="https://www.amazon.com/s?k=%22BC+Research%22"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-300 hover:underline font-bold"
                  >
                    Amazon ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* AUDIO & STOREFRONTS */}
        <section id="audio" className="rounded-2xl p-8 bg-[#15171e] border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300">
              04 // Game Audio &amp; Licensing
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">
              Royalty-Free Hybrid Soundtracks &amp; Loop Packs
            </h2>
            <p className="text-sm text-zinc-400">
              Mastered hybrid genre loop packs and transition stingers for indie game developers, video editors, and streamers — distributed via Gumroad and itch.io.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <a
              href="https://bcresearch.gumroad.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-mono text-xs font-bold uppercase tracking-wider transition-colors"
            >
              Gumroad ↗
            </a>
            <a
              href="https://mrdvck.itch.io"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-white hover:bg-white/10 font-mono text-xs font-bold uppercase tracking-wider transition-colors"
            >
              itch.io (mrdvck) ↗
            </a>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-white/10 bg-[#0a0b0e] mt-16">
        <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-zinc-500">
          <div>
            © {new Date().getFullYear()} BC Research Foundry &amp; Publishing • bcresearch.net
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="mailto:bcprojects82@gmail.com" className="hover:text-zinc-200 transition-colors">
              bcprojects82@gmail.com
            </a>
            <span>•</span>
            <a
              href="https://bcresearch.gumroad.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-300 transition-colors"
            >
              Gumroad
            </a>
            <span>•</span>
            <a
              href="https://cults3d.com/en/users/DvckCoder/creations"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-300 transition-colors"
            >
              Cults3D
            </a>
            <span>•</span>
            <a
              href="https://business.pinterest.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-amber-300 transition-colors"
            >
              Pinterest
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
