"use client";

import React from "react";
import contracts from "@/config/contracts.json";
import { VaultCard } from "@/components/VaultCard";
import {
  Vault,
  Coins,
  Percent,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  DollarSign,
} from "lucide-react";

export default function VaultPage() {
  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-b from-surface-card to-surface border border-border p-8 overflow-hidden shadow-2xl relative">
        <div className="max-w-3xl relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold mb-4">
            <Vault className="w-3.5 h-3.5" />
            <span>Counterparty Liquidity Pools</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Perpify LP Vaults
          </h1>

          <p className="text-gray-300 text-sm sm:text-base mt-3 leading-relaxed">
            Deposit USDC into per-market ERC4626 vaults to back perpetual trader solvency. As the counterparty to traders, liquidity providers earn 70% of all opening and closing fees plus liquidated collateral, growing the vault share price monotonically over time.
          </p>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-border/60 text-xs font-mono">
          <div>
            <span className="text-gray-400 block text-[11px]">Fee Distribution</span>
            <span className="text-xl font-bold text-profit mt-1 block">70% to LPs</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[11px]">Underlying Asset</span>
            <span className="text-xl font-bold text-white mt-1 block">MockUSDC (6 dec)</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[11px]">Initial Liquidity</span>
            <span className="text-xl font-bold text-white mt-1 block">$500,000 / pool</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[11px]">Redemption Period</span>
            <span className="text-xl font-bold text-blue-400 mt-1 block">Instant (Uncapped)</span>
          </div>
        </div>
      </div>

      {/* 3 Seeded Vault Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {contracts.markets.map((market) => (
          <VaultCard key={market.id} market={market} />
        ))}
      </div>

      {/* How It Works Guide */}
      <div className="bg-surface-card rounded-2xl border border-border p-6 shadow-xl text-xs font-mono">
        <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>How Perpify LP Vaults Generate Yield</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-gray-300 leading-relaxed">
          <div className="p-4 rounded-xl bg-surface border border-border">
            <div className="font-bold text-white text-sm mb-1">1. Trading Fee Cut</div>
            <p className="text-gray-400 text-[11px]">
              Every trade opened or closed pays a 0.10% (10 bps) fee. 70% is transferred directly to the vault contract, instantly increasing totalAssets().
            </p>
          </div>

          <div className="p-4 rounded-xl bg-surface border border-border">
            <div className="font-bold text-white text-sm mb-1">2. Trader PnL Counterparty</div>
            <p className="text-gray-400 text-[11px]">
              When traders lose on closed trades or get liquidated, the loss flows into the LP vault. When traders win, profits are paid from this pool.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-surface border border-border">
            <div className="font-bold text-white text-sm mb-1">3. Monotonic Share Price</div>
            <p className="text-gray-400 text-[11px]">
              LP share price is determined by totalAssets() / totalSupply(). As fees accumulate, each LP share redeems for more USDC upon withdrawal.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
