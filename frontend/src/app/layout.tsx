import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Perpify | RWA Perpetual Futures DEX",
  description: "On-chain perpetuals exchange for real-world assets: private company valuations, macro economic prints, regional housing indices.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-gray-100 flex flex-col antialiased selection:bg-blue-600/30 selection:text-blue-200">
        <Providers>
          <Navbar />
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
            {children}
          </main>
          <footer className="border-t border-border/60 py-6 text-center text-xs text-gray-500 font-mono">
            <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
              <div>Perpify Protocol — On-Chain RWA Perpetual DEX (Foundry + vAMM + Anvil)</div>
              <div className="text-gray-400">Mock Oracle Feed Active (5s Updates)</div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
