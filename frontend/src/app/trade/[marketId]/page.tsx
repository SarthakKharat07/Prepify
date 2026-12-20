"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { mockOracleAbi, perpMarketAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { PriceChart } from "@/components/PriceChart";
import { OrderForm } from "@/components/OrderForm";
import { PositionsTable } from "@/components/PositionsTable";
import { formatUSD, formatPriceByMarket } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Building2,
  BarChart3,
  Home,
  ChevronDown,
  Clock,
  Layers,
  Shield,
  Zap,
} from "lucide-react";

export default function TradePage() {
  const params = useParams();
  const router = useRouter();

  const marketId = parseInt(params.marketId as string, 10) || 1;
  const currentMarket =
    contracts.markets.find((m) => m.id === marketId) || contracts.markets[0];

  const marketAddress = currentMarket.marketAddress as `0x${string}`;

  // Read Live Oracle Price
  const { data: oracleData, refetch: refetchPrice } = useReadContract({
    address: contracts.oracle as `0x${string}`,
    abi: mockOracleAbi,
    functionName: "getPrice",
    args: [BigInt(currentMarket.id)],
  });

  // Read Market Summary
  const { data: summary, refetch: refetchSummary } = useReadContract({
    address: marketAddress,
    abi: perpMarketAbi,
    functionName: "getMarketSummary",
  });

  const priceBig = oracleData ? oracleData[0] : BigInt(0);
  const curNum = Number(priceBig) / 1e8;
  const initialPrice = currentMarket.initialPrice;

  const priceDiff = curNum - initialPrice;
  const pctChange = initialPrice > 0 ? (priceDiff / initialPrice) * 100 : 0;
  const isPositive = priceDiff >= 0;

  const longOI = summary ? Number(summary[2]) / 1e6 : 0;
  const shortOI = summary ? Number(summary[3]) / 1e6 : 0;
  const fundingRateBps = summary ? Number(summary[4]) : 0;
  const fundingRatePct = (fundingRateBps / 100).toFixed(3);
  const vaultTVL = summary ? Number(summary[5]) / 1e6 : 500_000;

  const handlePositionOpened = () => {
    refetchPrice();
    refetchSummary();
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Market Selector & Ticker Bar */}
      <div className="bg-surface-card border border-border rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        {/* Market Switcher */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-surface p-1 rounded-xl border border-border">
            {contracts.markets.map((m) => (
              <button
                key={m.id}
                onClick={() => router.push(`/trade/${m.id}`)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  m.id === marketId
                    ? "bg-surface-card text-white shadow-sm border border-border"
                    : "text-gray-400 hover:text-white"
                }`}
              >
                {m.id === 1 ? (
                  <Building2 className="w-3.5 h-3.5 text-indigo-400" />
                ) : m.id === 2 ? (
                  <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Home className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>{m.symbol}</span>
              </button>
            ))}
          </div>

          <div className="hidden sm:block text-xs text-gray-400 font-mono">
            {currentMarket.description}
          </div>
        </div>

        {/* Ticker Metrics */}
        <div className="flex flex-wrap items-center gap-6 text-xs font-mono">
          <div>
            <div className="text-gray-500 text-[10px]">MARK PRICE</div>
            <div className="text-base font-bold text-white font-mono">
              {priceBig > BigInt(0) ? formatPriceByMarket(marketId, priceBig) : "Loading..."}
            </div>
          </div>

          <div>
            <div className="text-gray-500 text-[10px]">24H CHANGE</div>
            <div
              className={`font-bold flex items-center gap-0.5 ${
                isPositive ? "text-profit" : "text-loss"
              }`}
            >
              {isPositive ? "+" : ""}
              {pctChange.toFixed(2)}%
            </div>
          </div>

          <div>
            <div className="text-gray-500 text-[10px]">1H FUNDING</div>
            <div
              className={`font-semibold ${
                fundingRateBps > 0 ? "text-profit" : fundingRateBps < 0 ? "text-loss" : "text-gray-300"
              }`}
            >
              {fundingRateBps > 0 ? "+" : ""}
              {fundingRatePct}%
            </div>
          </div>

          <div>
            <div className="text-gray-500 text-[10px]">OPEN INTEREST (L/S)</div>
            <div className="text-white font-medium">
              <span className="text-profit">${(longOI / 1000).toFixed(1)}k</span> /{" "}
              <span className="text-loss">${(shortOI / 1000).toFixed(1)}k</span>
            </div>
          </div>

          <div>
            <div className="text-gray-500 text-[10px]">LP VAULT TVL</div>
            <div className="text-white font-medium">{formatUSD(vaultTVL)}</div>
          </div>
        </div>
      </div>

      {/* Main Grid: Left = Chart + Positions, Right = Order Form */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Price Chart */}
          <PriceChart
            marketId={marketId}
            marketName={currentMarket.name}
            marketSymbol={currentMarket.symbol}
            currentPrice={priceBig}
            initialPrice={initialPrice}
          />

          {/* User Positions Table */}
          <PositionsTable
            currentMarketId={marketId}
            onPositionClosed={handlePositionOpened}
          />
        </div>

        {/* Right Column (1 Col) - Order Form & Details */}
        <div className="space-y-6">
          <OrderForm
            marketId={marketId}
            marketAddress={marketAddress}
            currentPrice={priceBig}
            onPositionOpened={handlePositionOpened}
          />

          {/* Market Specs Card */}
          <div className="bg-surface-card rounded-2xl border border-border p-5 text-xs font-mono space-y-3">
            <h4 className="font-bold text-white text-sm">Market Specifications</h4>
            <div className="flex items-center justify-between text-gray-400">
              <span>Pricing Model</span>
              <span className="text-gray-200">vAMM Constant Product</span>
            </div>
            <div className="flex items-center justify-between text-gray-400">
              <span>Virtual Depth</span>
              <span className="text-gray-200">$5,000,000 USDC</span>
            </div>
            <div className="flex items-center justify-between text-gray-400">
              <span>Max Leverage</span>
              <span className="text-gray-200">10x</span>
            </div>
            <div className="flex items-center justify-between text-gray-400">
              <span>Maintenance Margin</span>
              <span className="text-amber-400 font-bold">5.0%</span>
            </div>
            <div className="flex items-center justify-between text-gray-400">
              <span>Trading Fee</span>
              <span className="text-gray-200">0.10% (70% to LP)</span>
            </div>
            <div className="flex items-center justify-between text-gray-400">
              <span>Oracle Feed</span>
              <span className="text-blue-400">MockOracle (8 Decimals)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
