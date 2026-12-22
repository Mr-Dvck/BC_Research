"use client";

import { useState, useRef, useEffect } from 'react';
import { Send, Zap, Shield, Search, Book, Music } from 'lucide-react';

type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
};

export default function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const initialMessages: Message[] = [
        {
          id: 'system-init-1',
          role: 'assistant',
          content: "Uplink Established. I am the BC Navigator. I provide operational access to BC Research's forensic archives, clinical studies, and growing list of products.",
          timestamp: new Date(),
        }
      ];
      setMessages(initialMessages);
    }, 800);
    return () => clearTimeout(timer);
  }, []);

  const quickPrompts = [
    { text: "What is the Suno Single-Payload Method?", icon: Zap },
    { text: "Explain Tim BC's Suno forensic findings", icon: Search },
    { text: "What is Dopamine Jackpot about?", icon: Book },
    { text: "How do I get Tim BC's music?", icon: Music },
    { text: "What is SunoShield?", icon: Shield },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // Simulated response logic for the guide AI
    setTimeout(() => {
      let response = "I'm analyzing the BC Research archives for that inquiry. ";
      
      if (input.toLowerCase().includes('suno')) {
        response = "The Suno Forensic Audit conducted by Tim B.C. exposes a 71-tracker stack and catastrophic memory leaks used for unconsented data harvesting. You can read the full institutional report in the Analysts section.";
      } else if (input.toLowerCase().includes('jackpot')) {
        response = "Dopamine Jackpot is Tim B.C.'s published autopsy of 'Latent Space Casinos.' It provides the tactical Inverse Workflow Protocol (IWP) to beat generative extraction architectures.";
      } else if (input.toLowerCase().includes('music') || input.toLowerCase().includes('cybergod')) {
        response = "The BC Trax section contains the Ducktronikz catalog by CyberGod. This creative arm represents the Lead Auditor's output as an industrial music producer.";
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response,
        timestamp: new Date(),
      };
      
      setMessages((prev) => [...prev, assistantMessage]);
      setIsLoading(false);
    }, 1000);
  };

  return (
    <div className="flex flex-col h-[600px] glass-panel overflow-hidden bg-surface/30 backdrop-blur-md">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border bg-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-accent rounded-full animate-pulse shadow-[0_0_8px_rgba(37,99,235,0.6)]" />
          <span className="text-[10px] font-mono font-bold tracking-widest text-accent uppercase">BC RESEARCH AI NAVIGATOR</span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
        {messages.map((message) => (
          <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] p-4 rounded-card text-sm leading-relaxed ${
              message.role === 'user' ? 'bg-accent text-white ml-12' : 'bg-white/5 border border-border text-foreground mr-12'
            }`}>
              {message.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white/5 border border-border p-4 rounded-card">
              <div className="flex gap-1">
                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" />
                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce delay-150" />
                <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce delay-300" />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer */}
      <div className="p-6 border-t border-border bg-black/20">
        <div className="flex flex-wrap gap-2 mb-6">
          {quickPrompts.map((btn, i) => (
            <button
              key={i}
              onClick={() => { setInput(btn.text); }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-pill border border-border bg-surface/50 text-[10px] font-mono text-muted hover:border-accent hover:text-accent transition-all whitespace-nowrap"
            >
              <btn.icon size={10} />
              {btn.text}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Query the Hub..."
            className="flex-1 bg-white/5 border border-border rounded-sm px-4 py-3 text-sm focus:border-accent outline-none placeholder:text-muted/50"
          />
          <button type="submit" className="bg-accent text-white p-3 rounded-sm hover:brightness-110 transition-all">
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
}
