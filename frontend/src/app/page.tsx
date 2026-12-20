"use client";

import React from "react";
import Link from "next/link";
import { MarketsTable } from "@/components/MarketsTable";
import { PositionsTable } from "@/components/PositionsTable";
import {
  TrendingUp,
  Vault,
  Zap,
  ShieldCheck,
  Cpu,
  ArrowRight,
  Database,
  BarChart2,
} from "lucide-react";

export default function HomePage() {
  return (
    <div className="space-y-8 pb-12">
      {/* Hero Banner */}
      <div className="relative rounded-3xl bg-gradient-to-b from-surface-card to-surface border border-border p-8 sm:p-10 overflow-hidden shadow-2xl">
        {/* Decorative background glow */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-semibold mb-4">
            <Zap className="w-3.5 h-3.5" />
            <span>Next-Gen RWA Financial Primitives</span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight">
            Perpetuals for <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-emerald-400 bg-clip-text text-transparent">
              Real-World Assets
            </span>
          </h1>

          <p className="text-gray-300 text-sm sm:text-base mt-4 leading-relaxed max-w-2xl">
            Go leveraged long or short on private tech unicorn valuations, US CPI inflation prints, and Case-Shiller regional housing indices. Backed by pooled USDC LP solvency and automated mock oracle feeds.
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-6">
            <Link
              href="/trade/1"
              className="px-6 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm shadow-lg shadow-blue-500/25 transition-all flex items-center gap-2 hover:scale-[1.02]"
            >
              <span>Launch Terminal</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              href="/vault"
              className="px-6 py-3 rounded-xl bg-surface hover:bg-surface-hover border border-border text-gray-200 font-bold text-sm transition-colors flex items-center gap-2"
            >
              <Vault className="w-4 h-4 text-emerald-400" />
              <span>Provide LP (Earn 70% Fees)</span>
            </Link>
          </div>
        </div>

        {/* Protocol Highlights Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-10 pt-8 border-t border-border/60 text-xs font-mono">
          <div>
            <div className="text-gray-400">Total Seed Liquidity</div>
            <div className="text-xl font-bold text-white mt-1">$1,500,000</div>
          </div>
          <div>
            <div className="text-gray-400">Max Leverage</div>
            <div className="text-xl font-bold text-white mt-1">10x Isolated</div>
          </div>
          <div>
            <div className="text-gray-400">Trading Fee</div>
            <div className="text-xl font-bold text-emerald-400 mt-1">0.10% (10 bps)</div>
          </div>
          <div>
            <div className="text-gray-400">Maintenance Margin</div>
            <div className="text-xl font-bold text-amber-400 mt-1">5.0%</div>
          </div>
        </div>
      </div>

      {/* Market List Table */}
      <section>
        <MarketsTable />
      </section>

      {/* User's Open Positions Panel */}
      <section>
        <PositionsTable />
      </section>

      {/* Architecture Explainer Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
        <div className="p-6 rounded-2xl bg-surface-card border border-border">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-4">
            <Cpu className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-2">vAMM Pricing Engine</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Execution slippage is calculated via a constant-product virtual liquidity pool ($5M depth) centered continuously on the external reference price, preventing off-market price drift.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-surface-card border border-border">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4">
            <Vault className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-2">Pooled LP Solvency</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            Per-market ERC4626 vaults back trader solvency. LPs receive 70% of open/close fees and trader losses, increasing the share price over time.
          </p>
        </div>

        <div className="p-6 rounded-2xl bg-surface-card border border-border">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 mb-4">
            <Database className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-white mb-2">Active Mock Oracle</h3>
          <p className="text-xs text-gray-400 leading-relaxed">
            A standalone background daemon nudges market prices every 5s using a ±0.3% random walk, simulating live financial prints and driving continuous PnL updates.
          </p>
        </div>
      </section>
    </div>
  );
}
