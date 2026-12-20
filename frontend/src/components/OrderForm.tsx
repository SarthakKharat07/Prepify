"use client";

import React, { useState, useMemo } from "react";
import {
  useAccount,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { mockUsdcAbi, perpMarketAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { formatUSD, formatPriceByMarket } from "@/lib/utils";
import { useToast } from "@/app/providers";
import {
  TrendingUp,
  TrendingDown,
  Info,
  ShieldAlert,
  Loader2,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

interface OrderFormProps {
  marketId: number;
  marketAddress: `0x${string}`;
  currentPrice: bigint | number;
  onPositionOpened?: () => void;
}

export function OrderForm({
  marketId,
  marketAddress,
  currentPrice,
  onPositionOpened,
}: OrderFormProps) {
  const { address, isConnected } = useAccount();
  const { toast } = useToast();

  const [isLong, setIsLong] = useState(true);
  const [collateralStr, setCollateralStr] = useState("100");
  const [leverage, setLeverage] = useState(5);

  const collateralNum = parseFloat(collateralStr) || 0;
  const collateralBig = BigInt(Math.max(0, Math.floor(collateralNum * 1e6)));

  const curPriceNum =
    typeof currentPrice === "bigint"
      ? Number(currentPrice) / 1e8
      : Number(currentPrice);

  // Read USDC Balance
  const { data: balance, refetch: refetchBalance } = useReadContract({
    address: contracts.usdc as `0x${string}`,
    abi: mockUsdcAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  // Read Allowance
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: contracts.usdc as `0x${string}`,
    abi: mockUsdcAbi,
    functionName: "allowance",
    args: address ? [address, marketAddress] : undefined,
  });

  const { writeContractAsync, isPending } = useWriteContract();

  // Mathematical calculations
  const notionalSize = collateralNum * leverage;
  const tradingFee = notionalSize * 0.001; // 0.10%
  const netCollateral = Math.max(0, collateralNum - tradingFee);

  // vAMM slippage estimation ($5M depth)
  const slippagePct = Math.min(0.05, notionalSize / (2 * 5_000_000));
  const estimatedEntryPrice = isLong
    ? curPriceNum * (1 + slippagePct)
    : curPriceNum * (1 - slippagePct);

  // Liquidation price calculation: P_entry * (1 -/+ (1 - 0.05)/leverage)
  const estimatedLiqPrice = useMemo(() => {
    if (curPriceNum <= 0 || leverage <= 0) return 0;
    const lossBuffer = (1 - 0.05) / leverage; // 0.95 / leverage
    if (isLong) {
      return Math.max(0, estimatedEntryPrice * (1 - lossBuffer));
    } else {
      return estimatedEntryPrice * (1 + lossBuffer);
    }
  }, [isLong, estimatedEntryPrice, leverage, curPriceNum]);

  const needsApproval = allowance !== undefined && allowance < collateralBig;

  const handleApprove = async () => {
    try {
      const hash = await writeContractAsync({
        address: contracts.usdc as `0x${string}`,
        abi: mockUsdcAbi,
        functionName: "approve",
        args: [marketAddress, BigInt(1_000_000 * 1e6)], // 1M allowance for convenience
      });

      toast({
        type: "info",
        title: "Approving USDC...",
        message: "USDC allowance transaction submitted.",
        hash,
      });

      setTimeout(() => refetchAllowance(), 1500);
    } catch (err: any) {
      toast({
        type: "error",
        title: "Approval Failed",
        message: err.shortMessage || err.message,
      });
    }
  };

  const handleOpenPosition = async () => {
    if (!address) {
      toast({
        type: "error",
        title: "Wallet Not Connected",
        message: "Please connect your wallet to trade.",
      });
      return;
    }

    if (collateralNum < 10) {
      toast({
        type: "error",
        title: "Minimum Collateral is $10",
        message: "Please enter at least 10 USDC.",
      });
      return;
    }

    if (balance !== undefined && balance < collateralBig) {
      toast({
        type: "error",
        title: "Insufficient USDC Balance",
        message: "Use the Faucet in the navbar to get test USDC.",
      });
      return;
    }

    try {
      const hash = await writeContractAsync({
        address: marketAddress,
        abi: perpMarketAbi,
        functionName: "openPosition",
        args: [isLong, collateralBig, BigInt(leverage)],
      });

      toast({
        type: "success",
        title: `${isLong ? "Long" : "Short"} Position Opened!`,
        message: `Successfully opened ${leverage}x ${isLong ? "Long" : "Short"} for ${formatUSD(notionalSize)}.`,
        hash,
      });

      refetchBalance();
      if (onPositionOpened) {
        setTimeout(onPositionOpened, 1200);
      }
    } catch (err: any) {
      toast({
        type: "error",
        title: "Order Execution Failed",
        message: err.shortMessage || err.message,
      });
    }
  };

  return (
    <div className="w-full bg-surface-card rounded-2xl border border-border p-5 flex flex-col justify-between">
      <div>
        {/* Long / Short Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-surface rounded-xl border border-border mb-5">
          <button
            onClick={() => setIsLong(true)}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              isLong
                ? "bg-profit text-white shadow-lg shadow-profit/20"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>LONG</span>
          </button>
          <button
            onClick={() => setIsLong(false)}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              !isLong
                ? "bg-loss text-white shadow-lg shadow-loss/20"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <TrendingDown className="w-4 h-4" />
            <span>SHORT</span>
          </button>
        </div>

        {/* Collateral Input */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
            <span className="font-medium">Collateral (USDC)</span>
            <span className="font-mono">
              Balance: {balance !== undefined ? formatUSD(balance) : "$0.00"}
            </span>
          </div>

          <div className="relative">
            <input
              type="number"
              min="10"
              max="1000000"
              step="10"
              value={collateralStr}
              onChange={(e) => setCollateralStr(e.target.value)}
              placeholder="100"
              className="w-full bg-surface border border-border rounded-xl px-4 py-3 text-white font-mono text-lg font-bold focus:outline-none focus:border-primary transition-colors"
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              <span className="text-xs font-bold text-gray-400">USDC</span>
              <button
                type="button"
                onClick={() => {
                  if (balance) {
                    setCollateralStr((Number(balance) / 1e6).toFixed(0));
                  }
                }}
                className="text-[10px] font-bold px-2 py-1 rounded bg-surface-card hover:bg-surface-hover text-blue-400 border border-border transition-colors"
              >
                MAX
              </button>
            </div>
          </div>
        </div>

        {/* Leverage Slider (1x to 10x) */}
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
            <span className="font-medium">Leverage</span>
            <span className="text-sm font-bold font-mono text-white">
              {leverage}x
            </span>
          </div>

          <input
            type="range"
            min="1"
            max="10"
            step="1"
            value={leverage}
            onChange={(e) => setLeverage(parseInt(e.target.value, 10))}
            className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer accent-primary"
          />

          {/* Quick leverage buttons */}
          <div className="grid grid-cols-4 gap-1.5 mt-2.5">
            {[1, 2, 5, 10].map((lev) => (
              <button
                key={lev}
                type="button"
                onClick={() => setLeverage(lev)}
                className={`py-1 rounded-lg text-xs font-mono font-medium border transition-colors ${
                  leverage === lev
                    ? "bg-primary/20 border-primary text-blue-400"
                    : "bg-surface border-border text-gray-400 hover:text-white"
                }`}
              >
                {lev}x
              </button>
            ))}
          </div>
        </div>

        {/* Order Details Breakdown */}
        <div className="space-y-2 p-3.5 bg-surface rounded-xl border border-border text-xs font-mono mb-5">
          <div className="flex items-center justify-between text-gray-400">
            <span>Position Size</span>
            <span className="text-white font-bold">{formatUSD(notionalSize)}</span>
          </div>

          <div className="flex items-center justify-between text-gray-400">
            <span>Est. Entry Price</span>
            <span className="text-white">
              {formatPriceByMarket(marketId, estimatedEntryPrice)}
            </span>
          </div>

          <div className="flex items-center justify-between text-gray-400">
            <span className="flex items-center gap-1 text-amber-400">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Est. Liq Price</span>
            </span>
            <span className="text-amber-400 font-bold">
              {formatPriceByMarket(marketId, estimatedLiqPrice)}
            </span>
          </div>

          <div className="flex items-center justify-between text-gray-400">
            <span>Trading Fee (0.10%)</span>
            <span className="text-gray-300">{formatUSD(tradingFee)}</span>
          </div>

          <div className="flex items-center justify-between text-gray-400">
            <span>Maintenance Margin</span>
            <span className="text-gray-300">5.0%</span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div>
        {!isConnected ? (
          <div className="text-center p-3 text-xs text-gray-400 bg-surface rounded-xl border border-border">
            Connect wallet to trade
          </div>
        ) : needsApproval ? (
          <button
            onClick={handleApprove}
            disabled={isPending}
            className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Approve USDC</span>
          </button>
        ) : (
          <button
            onClick={handleOpenPosition}
            disabled={isPending || collateralNum <= 0}
            className={`w-full py-3.5 rounded-xl font-bold text-sm text-white shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50 ${
              isLong
                ? "bg-profit hover:bg-emerald-400 shadow-profit/20"
                : "bg-loss hover:bg-rose-400 shadow-loss/20"
            }`}
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isLong ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
            <span>
              {isPending
                ? "Opening..."
                : `Open ${leverage}x ${isLong ? "Long" : "Short"}`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
