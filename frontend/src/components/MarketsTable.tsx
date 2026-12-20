"use client";

import React from "react";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { mockOracleAbi, perpMarketAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { formatUSD, formatPriceByMarket } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Building2,
  BarChart3,
  Home,
  ArrowRight,
  ShieldCheck,
  Vault,
} from "lucide-react";

export function MarketsTable() {
  return (
    <div className="w-full bg-surface-card rounded-2xl border border-border overflow-hidden shadow-2xl">
      <div className="px-6 py-5 border-b border-border flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white tracking-tight">Active RWA Perpetual Markets</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Trade leveraged perpetuals on private company valuations, macro prints, and real estate indices.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono px-3 py-1 rounded-lg bg-surface border border-border text-gray-300">
            vAMM + Pooled LP Solvency
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-surface text-gray-400 uppercase tracking-wider text-[11px] border-b border-border">
            <tr>
              <th className="px-6 py-3.5 font-medium">Market</th>
              <th className="px-6 py-3.5 font-medium">Index Price</th>
              <th className="px-6 py-3.5 font-medium">24h Change</th>
              <th className="px-6 py-3.5 font-medium">Open Interest</th>
              <th className="px-6 py-3.5 font-medium">Funding (1h)</th>
              <th className="px-6 py-3.5 font-medium">Vault TVL</th>
              <th className="px-6 py-3.5 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {contracts.markets.map((market) => (
              <MarketRow key={market.id} market={market} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MarketRow({ market }: { market: any }) {
  // Read Oracle Price
  const { data: oracleData } = useReadContract({
    address: contracts.oracle as `0x${string}`,
    abi: mockOracleAbi,
    functionName: "getPrice",
    args: [BigInt(market.id)],
  });

  // Read Market Summary
  const { data: summary } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "getMarketSummary",
  });

  const priceBig = oracleData ? oracleData[0] : BigInt(0);
  const curNum = Number(priceBig) / 1e8;
  const initialPrice = market.initialPrice;

  const priceDiff = curNum - initialPrice;
  const pctChange = initialPrice > 0 ? (priceDiff / initialPrice) * 100 : 0;
  const isPositive = priceDiff >= 0;

  const longOI = summary ? Number(summary[2]) / 1e6 : 0;
  const shortOI = summary ? Number(summary[3]) / 1e6 : 0;
  const totalOI = longOI + shortOI;
  const fundingRateBps = summary ? Number(summary[4]) : 0;
  const fundingRatePct = (fundingRateBps / 100).toFixed(3);
  const vaultTVL = summary ? Number(summary[5]) / 1e6 : 500_000;

  const getMarketIcon = (id: number) => {
    switch (id) {
      case 1:
        return <Building2 className="w-5 h-5 text-indigo-400" />;
      case 2:
        return <BarChart3 className="w-5 h-5 text-amber-400" />;
      case 3:
        return <Home className="w-5 h-5 text-emerald-400" />;
      default:
        return <TrendingUp className="w-5 h-5 text-blue-400" />;
    }
  };

  const getCategory = (id: number) => {
    switch (id) {
      case 1:
        return "Private Equity Valuation";
      case 2:
        return "Macro Economic Print";
      case 3:
        return "Regional Housing Index";
      default:
        return "Real-World Asset";
    }
  };

  return (
    <tr className="hover:bg-surface/50 transition-colors group">
      {/* Market Name & Symbol */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center shrink-0">
            {getMarketIcon(market.id)}
          </div>
          <div>
            <div className="font-bold text-white text-sm flex items-center gap-2">
              <span>{market.name}</span>
              <span className="text-[10px] text-gray-400 font-mono font-normal px-1.5 py-0.5 rounded bg-surface border border-border">
                {market.symbol}
              </span>
            </div>
            <div className="text-[11px] text-gray-400 mt-0.5">{getCategory(market.id)}</div>
          </div>
        </div>
      </td>

      {/* Index Price */}
      <td className="px-6 py-4">
        <div className="text-base font-bold text-white font-mono">
          {priceBig > BigInt(0) ? formatPriceByMarket(market.id, priceBig) : "Loading..."}
        </div>
        <div className="text-[10px] text-gray-500">8 Decimals Chainlink Standard</div>
      </td>

      {/* 24h Change */}
      <td className="px-6 py-4">
        <span
          className={`inline-flex items-center gap-1 font-bold ${
            isPositive ? "text-profit" : "text-loss"
          }`}
        >
          {isPositive ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
          <span>{isPositive ? "+" : ""}{pctChange.toFixed(2)}%</span>
        </span>
      </td>

      {/* Open Interest */}
      <td className="px-6 py-4">
        <div className="text-white font-medium">{formatUSD(totalOI)}</div>
        <div className="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5">
          <span className="text-profit">L: {formatUSD(longOI, 0)}</span>
          <span>|</span>
          <span className="text-loss">S: {formatUSD(shortOI, 0)}</span>
        </div>
      </td>

      {/* Funding Rate */}
      <td className="px-6 py-4">
        <span
          className={`font-semibold ${
            fundingRateBps > 0 ? "text-profit" : fundingRateBps < 0 ? "text-loss" : "text-gray-300"
          }`}
        >
          {fundingRateBps > 0 ? "+" : ""}{fundingRatePct}% / hr
        </span>
        <div className="text-[10px] text-gray-500">Continuous Settle</div>
      </td>

      {/* Vault TVL */}
      <td className="px-6 py-4">
        <div className="text-white font-medium">{formatUSD(vaultTVL)}</div>
        <div className="text-[10px] text-blue-400">pLP Solvency Pool</div>
      </td>

      {/* Action Buttons */}
      <td className="px-6 py-4 text-right">
        <div className="flex items-center justify-end gap-2">
          <Link
            href={`/trade/${market.id}`}
            className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all flex items-center gap-1.5"
          >
            <span>Trade</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/vault"
            className="px-3 py-2 rounded-xl bg-surface hover:bg-surface-hover text-gray-300 border border-border text-xs transition-colors"
            title="Provide LP"
          >
            <Vault className="w-3.5 h-3.5" />
          </Link>
        </div>
      </td>
    </tr>
  );
}
