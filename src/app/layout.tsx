import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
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
  title: "BC Research | Type Foundry, Parametric 3D & Independent Publishing",
  description:
    "BC Research is an independent digital studio crafting commercial display typefaces, support-free parametric 3D printables, specialty print books, and royalty-free audio packs.",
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
      <body className="min-h-full flex flex-col bg-[#0e0f13] text-[#f4f4f5]" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
