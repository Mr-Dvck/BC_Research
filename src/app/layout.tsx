import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://bcresearch.net"
  ),
  title: {
    default: "BC Research | Corporate Hiring-Freeze & Layoff Signal Intelligence",
    template: "%s | BC Research",
  },
  description:
    "Spot corporate hiring freezes and restructuring risk 30–90 days early by joining public ATS job boards (Greenhouse, Lever, Ashby), SEC EDGAR 8-K filings, and State WARN Act notices.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${mono.variable} h-full antialiased scroll-smooth`}
    >
      <body
        className="min-h-full flex flex-col bg-[#0e0f13] text-[#f4f4f5]"
        suppressHydrationWarning
      >
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
