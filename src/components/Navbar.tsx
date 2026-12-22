"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';

interface NavbarProps {
  activeView: string;
  onNavigate: (view: string) => void;
}

const Navbar = ({ activeView, onNavigate }: NavbarProps) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { name: 'Audits', id: 'audits' },
    { name: 'Creators', id: 'chat' },
    { name: 'Products', id: 'products' },
    { name: 'BC Trax', id: 'music' },
    { name: 'About', id: 'about' },
    { name: 'Legal', id: 'legal' },
  ];

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 h-18 flex items-center justify-between px-6 transition-all duration-300 ${scrolled || activeView !== 'hero' ? 'bg-background/85 backdrop-blur-md border-b border-border' : 'bg-transparent'}`}>
      <button 
        onClick={() => onNavigate('hero')}
        className="flex items-center gap-2 outline-none group"
      >
        <img src="/assets/full_logo.png" alt="BC Research" className="h-12 object-contain" />
      </button>
      
      <div className="hidden md:flex items-center gap-8">
        {navItems.map((item) => (
          <button 
            key={item.id} 
            onClick={() => onNavigate(item.id)}
            className={`text-[10px] font-mono font-bold uppercase tracking-widest transition-all outline-none ${activeView === item.id ? 'text-accent' : 'text-muted hover:text-foreground'}`}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-4">
        <div className="w-2 h-2 rounded-full bg-accent animate-pulse shadow-[0_0_8px_rgba(37,99,235,0.6)]" />
        <span className="text-[10px] font-mono font-bold text-accent uppercase tracking-tighter">System Active</span>
      </div>
    </nav>
  );
};

export default Navbar;
