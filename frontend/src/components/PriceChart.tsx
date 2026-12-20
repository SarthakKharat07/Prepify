"use client";

import React, { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { formatPriceByMarket } from "@/lib/utils";
import { Activity, Clock } from "lucide-react";

interface PriceChartProps {
  marketId: number;
  marketName: string;
  marketSymbol: string;
  currentPrice: bigint | number;
  initialPrice: number;
}

export function PriceChart({
  marketId,
  marketName,
  marketSymbol,
  currentPrice,
  initialPrice,
}: PriceChartProps) {
  const [data, setData] = useState<{ time: string; price: number }[]>([]);
  const [timeframe, setTimeframe] = useState<"1H" | "24H" | "7D" | "1M">("24H");

  // Numeric current price
  const curNum = typeof currentPrice === "bigint" ? Number(currentPrice) / 1e8 : Number(currentPrice);

  // Generate seed historical series around initialPrice
  useEffect(() => {
    const points: { time: string; price: number }[] = [];
    const count = 30;
    const base = initialPrice > 0 ? initialPrice : curNum;
    const now = Math.floor(Date.now() / 1000);

    for (let i = count; i >= 1; i--) {
      const timeStr = new Date((now - i * 300) * 1000).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      // Small simulated organic curve
      const variance = (Math.sin(i / 3) * 0.015 + (Math.random() - 0.5) * 0.008) * base;
      points.push({
        time: timeStr,
        price: Number((base + variance).toFixed(marketId === 2 ? 3 : 2)),
      });
    }

    // Add current price as newest point
    points.push({
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      price: curNum,
    });

    setData(points);
  }, [marketId, initialPrice]);

  // Append or update newest tick when oracle updates currentPrice
  useEffect(() => {
    if (!curNum || curNum <= 0) return;
    setData((prev) => {
      if (prev.length === 0) return prev;
      const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      const last = prev[prev.length - 1];
      if (last.price === curNum) return prev;

      const updated = [...prev];
      if (updated.length > 40) updated.shift();
      updated.push({
        time: nowStr,
        price: curNum,
      });
      return updated;
    });
  }, [curNum]);

  const firstPrice = data[0]?.price || curNum;
  const priceChange = curNum - firstPrice;
  const pctChange = firstPrice > 0 ? (priceChange / firstPrice) * 100 : 0;
  const isPositive = priceChange >= 0;

  const minPrice = Math.min(...data.map((d) => d.price), curNum) * 0.995;
  const maxPrice = Math.max(...data.map((d) => d.price), curNum) * 1.005;

  return (
    <div className="w-full h-full bg-surface-card rounded-2xl border border-border p-5 flex flex-col justify-between">
      {/* Top Header of Chart */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white tracking-tight">{marketName}</h2>
            <span className="text-xs font-mono px-2 py-0.5 rounded bg-surface border border-border text-gray-300">
              {marketSymbol}
            </span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-profit font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-profit animate-pulse" />
              <span>Live Oracle Feed</span>
            </div>
          </div>

          <div className="flex items-baseline gap-3 mt-1.5">
            <span className="text-3xl font-extrabold font-mono text-white tracking-tight">
              {formatPriceByMarket(marketId, curNum)}
            </span>
            <span
              className={`text-sm font-semibold font-mono flex items-center gap-0.5 ${
                isPositive ? "text-profit" : "text-loss"
              }`}
            >
              {isPositive ? "+" : ""}
              {pctChange.toFixed(2)}% (24h)
            </span>
          </div>
        </div>

        {/* Timeframe Selectors */}
        <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-border">
          {(["1H", "24H", "7D", "1M"] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                timeframe === tf
                  ? "bg-surface-card text-white shadow-sm"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Recharts Area Container */}
      <div className="w-full h-[320px] relative">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="colorLoss" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="time"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#6b7280", fontSize: 11, fontFamily: "monospace" }}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[minPrice, maxPrice]}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#6b7280", fontSize: 11, fontFamily: "monospace" }}
              tickFormatter={(v) => v.toFixed(marketId === 2 ? 2 : 1)}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  return (
                    <div className="bg-surface-card/95 border border-border px-3 py-2 rounded-xl shadow-xl text-xs font-mono">
                      <div className="text-gray-400">{payload[0].payload.time}</div>
                      <div className="text-white font-bold text-sm mt-0.5">
                        {formatPriceByMarket(marketId, payload[0].value as number)}
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area
              type="monotone"
              dataKey="price"
              stroke={isPositive ? "#10b981" : "#f43f5e"}
              strokeWidth={2.5}
              fillOpacity={1}
              fill={isPositive ? "url(#colorProfit)" : "url(#colorLoss)"}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between pt-3 border-t border-border/60 text-xs text-gray-400 font-mono">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-gray-500" />
          <span>Oracle Frequency: 5s Random Walk</span>
        </div>
        <div className="flex items-center gap-1.5 text-gray-400">
          <Activity className="w-3.5 h-3.5 text-blue-400" />
          <span>vAMM Constant Product Engine</span>
        </div>
      </div>
    </div>
  );
}
