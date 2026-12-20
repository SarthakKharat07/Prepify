"use client";

import React, { useState } from "react";
import {
  useAccount,
  useReadContract,
  useWriteContract,
} from "wagmi";
import { lpVaultAbi, mockUsdcAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { formatUSD } from "@/lib/utils";
import { useToast } from "@/app/providers";
import {
  Vault,
  ArrowDownToLine,
  ArrowUpFromLine,
  Coins,
  Percent,
  TrendingUp,
  Loader2,
  Sparkles,
} from "lucide-react";

interface VaultCardProps {
  market: {
    id: number;
    name: string;
    symbol: string;
    marketAddress: string;
    vaultAddress: string;
    description?: string;
  };
}

export function VaultCard({ market }: VaultCardProps) {
  const { address, isConnected } = useAccount();
  const { toast } = useToast();

  const [tab, setTab] = useState<"deposit" | "withdraw">("deposit");
  const [depositAmountStr, setDepositAmountStr] = useState("500");
  const [withdrawSharesStr, setWithdrawSharesStr] = useState("");

  const vaultAddress = market.vaultAddress as `0x${string}`;

  // 1. Vault Total Assets (TVL)
  const { data: totalAssets, refetch: refetchAssets } = useReadContract({
    address: vaultAddress,
    abi: lpVaultAbi,
    functionName: "totalAssets",
  });

  // 2. Share Price
  const { data: sharePriceBig, refetch: refetchPrice } = useReadContract({
    address: vaultAddress,
    abi: lpVaultAbi,
    functionName: "getSharePrice",
  });

  // 3. Accrued Fees
  const { data: cumulativeFees, refetch: refetchFees } = useReadContract({
    address: vaultAddress,
    abi: lpVaultAbi,
    functionName: "cumulativeTradingFees",
  });

  // 4. User Share Balance
  const { data: userShares, refetch: refetchShares } = useReadContract({
    address: vaultAddress,
    abi: lpVaultAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  // 5. Total Supply
  const { data: totalSupply } = useReadContract({
    address: vaultAddress,
    abi: lpVaultAbi,
    functionName: "totalSupply",
  });

  // 6. User USDC Balance
  const { data: usdcBalance, refetch: refetchUsdc } = useReadContract({
    address: contracts.usdc as `0x${string}`,
    abi: mockUsdcAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  // 7. Allowance
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: contracts.usdc as `0x${string}`,
    abi: mockUsdcAbi,
    functionName: "allowance",
    args: address ? [address, vaultAddress] : undefined,
  });

  const { writeContractAsync, isPending } = useWriteContract();

  const depNum = parseFloat(depositAmountStr) || 0;
  const depBig = BigInt(Math.max(0, Math.floor(depNum * 1e6)));

  const sharePriceNum = sharePriceBig ? Number(sharePriceBig) / 1e18 : 1.0;
  const userShareNum = userShares ? Number(userShares) / 1e18 : 0;
  const userAssetValue = userShareNum * sharePriceNum;

  const needsApproval = allowance !== undefined && allowance < depBig;

  const handleApprove = async () => {
    try {
      const hash = await writeContractAsync({
        address: contracts.usdc as `0x${string}`,
        abi: mockUsdcAbi,
        functionName: "approve",
        args: [vaultAddress, BigInt(1_000_000 * 1e6)],
      });

      toast({
        type: "info",
        title: "Approving Vault...",
        message: "USDC allowance transaction sent.",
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

  const handleDeposit = async () => {
    if (!address) return;
    if (depNum <= 0) return;

    try {
      const hash = await writeContractAsync({
        address: vaultAddress,
        abi: lpVaultAbi,
        functionName: "deposit",
        args: [depBig, address],
      });

      toast({
        type: "success",
        title: "LP Deposit Successful",
        message: `Deposited ${formatUSD(depNum)} into ${market.name} Vault.`,
        hash,
      });

      setTimeout(() => {
        refetchAssets();
        refetchPrice();
        refetchShares();
        refetchUsdc();
      }, 1200);
    } catch (err: any) {
      toast({
        type: "error",
        title: "Deposit Failed",
        message: err.shortMessage || err.message,
      });
    }
  };

  const handleWithdraw = async () => {
    if (!address) return;
    const withdrawNum = parseFloat(withdrawSharesStr) || 0;
    if (withdrawNum <= 0) return;
    const withdrawSharesBig = BigInt(Math.floor(withdrawNum * 1e18));

    try {
      const hash = await writeContractAsync({
        address: vaultAddress,
        abi: lpVaultAbi,
        functionName: "withdraw",
        args: [withdrawSharesBig, address],
      });

      toast({
        type: "success",
        title: "LP Withdrawal Successful",
        message: `Redeemed ${withdrawNum.toFixed(2)} LP shares.`,
        hash,
      });

      setTimeout(() => {
        refetchAssets();
        refetchPrice();
        refetchShares();
        refetchUsdc();
      }, 1200);
    } catch (err: any) {
      toast({
        type: "error",
        title: "Withdrawal Failed",
        message: err.shortMessage || err.message,
      });
    }
  };

  return (
    <div className="bg-surface-card rounded-2xl border border-border p-6 flex flex-col justify-between hover:border-border/80 transition-all shadow-xl">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
              <Vault className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-base">{market.name} Vault</h3>
              <p className="text-xs text-gray-400 font-mono">pLP-{market.symbol}</p>
            </div>
          </div>
          <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-profit">
            70% Fee Share
          </span>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-3 p-3.5 bg-surface rounded-xl border border-border mb-5 text-xs font-mono">
          <div>
            <span className="text-gray-400 block text-[11px]">Vault TVL</span>
            <span className="text-base font-bold text-white mt-0.5 block">
              {totalAssets !== undefined ? formatUSD(totalAssets) : "$0.00"}
            </span>
          </div>

          <div>
            <span className="text-gray-400 block text-[11px]">Share Price</span>
            <span className="text-base font-bold text-profit mt-0.5 block">
              ${sharePriceNum.toFixed(4)}
            </span>
          </div>

          <div>
            <span className="text-gray-400 block text-[11px]">Accrued Trade Fees</span>
            <span className="text-white font-medium mt-0.5 block">
              {cumulativeFees !== undefined ? formatUSD(cumulativeFees) : "$0.00"}
            </span>
          </div>

          <div>
            <span className="text-gray-400 block text-[11px]">Your LP Equity</span>
            <span className="text-blue-400 font-medium mt-0.5 block">
              ${userAssetValue.toFixed(2)}
            </span>
          </div>
        </div>

        {/* Deposit / Withdraw Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-surface rounded-xl border border-border mb-4">
          <button
            onClick={() => setTab("deposit")}
            className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              tab === "deposit"
                ? "bg-primary text-white shadow-md shadow-blue-500/20"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Deposit</span>
          </button>

          <button
            onClick={() => setTab("withdraw")}
            className={`py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              tab === "withdraw"
                ? "bg-surface-card text-white shadow-md"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
            <span>Withdraw</span>
          </button>
        </div>

        {/* Tab Inputs */}
        {tab === "deposit" ? (
          <div>
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span>Deposit USDC</span>
              <span className="font-mono">
                Avail: {usdcBalance !== undefined ? formatUSD(usdcBalance) : "$0.00"}
              </span>
            </div>

            <div className="relative mb-4">
              <input
                type="number"
                min="1"
                step="10"
                value={depositAmountStr}
                onChange={(e) => setDepositAmountStr(e.target.value)}
                placeholder="500"
                className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-white font-mono text-sm font-bold focus:outline-none focus:border-primary transition-colors"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                USDC
              </span>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between text-xs text-gray-400 mb-1.5">
              <span>Burn LP Shares</span>
              <span className="font-mono">
                Balance: {userShareNum.toFixed(2)} shares
              </span>
            </div>

            <div className="relative mb-4">
              <input
                type="number"
                min="0"
                step="1"
                value={withdrawSharesStr}
                onChange={(e) => setWithdrawSharesStr(e.target.value)}
                placeholder={userShareNum.toFixed(2)}
                className="w-full bg-surface border border-border rounded-xl px-4 py-2.5 text-white font-mono text-sm font-bold focus:outline-none focus:border-primary transition-colors"
              />
              <button
                type="button"
                onClick={() => setWithdrawSharesStr(userShareNum.toString())}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold px-2 py-0.5 rounded bg-surface-card hover:bg-surface-hover text-blue-400 border border-border"
              >
                MAX
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div>
        {!isConnected ? (
          <div className="text-center py-2.5 text-xs text-gray-400 bg-surface rounded-xl border border-border">
            Connect wallet to provide liquidity
          </div>
        ) : tab === "deposit" ? (
          needsApproval ? (
            <button
              onClick={handleApprove}
              disabled={isPending}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Approve USDC</span>
            </button>
          ) : (
            <button
              onClick={handleDeposit}
              disabled={isPending || depNum <= 0}
              className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs shadow-lg shadow-blue-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-3.5 h-3.5" />
              )}
              <span>Deposit {formatUSD(depNum)}</span>
            </button>
          )
        ) : (
          <button
            onClick={handleWithdraw}
            disabled={isPending || userShareNum <= 0}
            className="w-full py-2.5 rounded-xl bg-surface border border-border hover:bg-surface-hover text-white font-bold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowUpFromLine className="w-3.5 h-3.5" />
            )}
            <span>Withdraw Liquidity</span>
          </button>
        )}
      </div>
    </div>
  );
}
