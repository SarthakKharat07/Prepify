"use client";

import React, { useState } from "react";
import {
  useAccount,
  useReadContract,
  useReadContracts,
  useWriteContract,
} from "wagmi";
import { perpMarketAbi, mockOracleAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { formatUSD, formatPriceByMarket } from "@/lib/utils";
import { useToast } from "@/app/providers";
import {
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  Loader2,
  XCircle,
  AlertCircle,
  ExternalLink,
} from "lucide-react";

interface PositionsTableProps {
  currentMarketId?: number;
  onPositionClosed?: () => void;
}

export function PositionsTable({
  currentMarketId,
  onPositionClosed,
}: PositionsTableProps) {
  const { address, isConnected } = useAccount();
  const { toast } = useToast();
  const [closingId, setClosingId] = useState<number | null>(null);

  const { writeContractAsync } = useWriteContract();

  // Find markets to query
  const targetMarkets = contracts.markets;

  return (
    <div className="w-full bg-surface-card rounded-2xl border border-border overflow-hidden">
      <div className="px-5 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-white text-base">Your Open Positions</h3>
          <span className="text-xs text-gray-400 font-mono">
            (Auto-refreshes with Oracle ticks)
          </span>
        </div>
      </div>

      {!isConnected ? (
        <div className="py-12 text-center text-gray-400 text-sm">
          Connect your wallet to view your active perpetual positions.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-surface text-gray-400 uppercase tracking-wider text-[11px] border-b border-border">
              <tr>
                <th className="px-5 py-3 font-medium">Market</th>
                <th className="px-5 py-3 font-medium">Side / Lev</th>
                <th className="px-5 py-3 font-medium">Size (Notional)</th>
                <th className="px-5 py-3 font-medium">Collateral</th>
                <th className="px-5 py-3 font-medium">Entry Price</th>
                <th className="px-5 py-3 font-medium">Mark Price</th>
                <th className="px-5 py-3 font-medium">Est. Liq Price</th>
                <th className="px-5 py-3 font-medium">Unrealized PnL</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {targetMarkets.map((market) => (
                <MarketPositionsRow
                  key={market.id}
                  market={market}
                  userAddress={address!}
                  onCloseSuccess={onPositionClosed}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function MarketPositionsRow({
  market,
  userAddress,
  onCloseSuccess,
}: {
  market: any;
  userAddress: `0x${string}`;
  onCloseSuccess?: () => void;
}) {
  const { toast } = useToast();
  const [closingId, setClosingId] = useState<number | null>(null);
  const { writeContractAsync } = useWriteContract();

  // 1. Get position IDs for user in this market
  const { data: posIds, refetch: refetchIds } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "getUserPositions",
    args: [userAddress],
  });

  // 2. Fetch current Oracle Price for this market
  const { data: oracleData } = useReadContract({
    address: contracts.oracle as `0x${string}`,
    abi: mockOracleAbi,
    functionName: "getPrice",
    args: [BigInt(market.id)],
  });

  const markPrice = oracleData ? oracleData[0] : BigInt(0);

  if (!posIds || posIds.length === 0) {
    return null;
  }

  return (
    <>
      {posIds.map((id) => (
        <PositionItem
          key={id.toString()}
          market={market}
          positionId={id}
          markPrice={markPrice}
          onCloseSuccess={onCloseSuccess}
          refetchParent={refetchIds}
        />
      ))}
    </>
  );
}

function PositionItem({
  market,
  positionId,
  markPrice,
  onCloseSuccess,
  refetchParent,
}: {
  market: any;
  positionId: bigint;
  markPrice: bigint;
  onCloseSuccess?: () => void;
  refetchParent: () => void;
}) {
  const { toast } = useToast();
  const [isClosing, setIsClosing] = useState(false);
  const { writeContractAsync } = useWriteContract();

  // Read single position struct
  const { data: pos, refetch: refetchPos } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "getPosition",
    args: [positionId],
  });

  // Read unrealized PnL
  const { data: pnlData } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "getUnrealizedPnL",
    args: [positionId],
  });

  // Read liquidation price
  const { data: liqPrice } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "getLiquidationPrice",
    args: [positionId],
  });

  // Read liquidatable flag
  const { data: canLiquidate } = useReadContract({
    address: market.marketAddress as `0x${string}`,
    abi: perpMarketAbi,
    functionName: "isLiquidatable",
    args: [positionId],
  });

  if (!pos || !pos.isOpen) return null;

  const pnlVal = pnlData ? pnlData[0] : BigInt(0);
  const isProfit = pnlData ? pnlData[1] : false;
  const pnlNum = Number(pnlVal) / 1e6;
  const collateralNum = Number(pos.collateral) / 1e6;
  const pnlPct = collateralNum > 0 ? (pnlNum / collateralNum) * 100 : 0;

  const handleClose = async () => {
    try {
      setIsClosing(true);
      const hash = await writeContractAsync({
        address: market.marketAddress as `0x${string}`,
        abi: perpMarketAbi,
        functionName: "closePosition",
        args: [positionId],
      });

      toast({
        type: "success",
        title: "Position Closed",
        message: `Position #${positionId.toString()} closed at ${formatPriceByMarket(
          market.id,
          markPrice
        )}.`,
        hash,
      });

      setTimeout(() => {
        refetchPos();
        refetchParent();
        if (onCloseSuccess) onCloseSuccess();
      }, 1000);
    } catch (err: any) {
      toast({
        type: "error",
        title: "Close Failed",
        message: err.shortMessage || err.message,
      });
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <tr className="hover:bg-surface/50 transition-colors">
      {/* Market */}
      <td className="px-5 py-4">
        <div className="font-bold text-white text-sm">{market.name}</div>
        <div className="text-gray-400 text-[11px]">{market.symbol}</div>
      </td>

      {/* Side / Leverage */}
      <td className="px-5 py-4">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
            pos.isLong
              ? "bg-profit/10 text-profit border border-profit/20"
              : "bg-loss/10 text-loss border border-loss/20"
          }`}
        >
          {pos.isLong ? (
            <TrendingUp className="w-3 h-3" />
          ) : (
            <TrendingDown className="w-3 h-3" />
          )}
          <span>
            {pos.isLong ? "LONG" : "SHORT"} {pos.leverage.toString()}x
          </span>
        </span>
      </td>

      {/* Size */}
      <td className="px-5 py-4 text-white font-medium">
        {formatUSD(pos.notionalSize)}
      </td>

      {/* Collateral */}
      <td className="px-5 py-4 text-gray-300">
        {formatUSD(pos.collateral)}
      </td>

      {/* Entry Price */}
      <td className="px-5 py-4 text-gray-300">
        {formatPriceByMarket(market.id, pos.entryPrice)}
      </td>

      {/* Mark Price */}
      <td className="px-5 py-4 font-bold text-white">
        {formatPriceByMarket(market.id, markPrice)}
      </td>

      {/* Liquidation Price */}
      <td className="px-5 py-4">
        <div className="flex items-center gap-1 text-amber-400 font-medium">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>
            {liqPrice
              ? formatPriceByMarket(market.id, liqPrice)
              : "Calculating..."}
          </span>
        </div>
      </td>

      {/* Unrealized PnL */}
      <td className="px-5 py-4">
        <div
          className={`font-bold flex items-center gap-1 ${
            pnlNum >= 0 ? "text-profit" : "text-loss"
          }`}
        >
          <span>{pnlNum >= 0 ? "+" : ""}{formatUSD(pnlNum)}</span>
          <span className="text-[10px] font-normal opacity-90">
            ({pnlNum >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)
          </span>
        </div>
      </td>

      {/* Close Action Button */}
      <td className="px-5 py-4 text-right">
        <button
          onClick={handleClose}
          disabled={isClosing}
          className="px-3 py-1.5 rounded-lg bg-surface border border-border hover:border-loss/40 hover:bg-loss/10 hover:text-loss text-gray-300 text-xs font-semibold transition-all flex items-center gap-1 ml-auto disabled:opacity-50"
        >
          {isClosing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <XCircle className="w-3.5 h-3.5" />
          )}
          <span>Close</span>
        </button>
      </td>
    </tr>
  );
}
