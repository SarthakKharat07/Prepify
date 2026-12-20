"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount, useConnect, useDisconnect, useReadContract, useWriteContract } from "wagmi";
import { mockUsdcAbi } from "@/config/abis";
import contracts from "@/config/contracts.json";
import { formatUSD, shortenAddress } from "@/lib/utils";
import { useToast } from "@/app/providers";
import {
  TrendingUp,
  Vault,
  LayoutGrid,
  Wallet,
  Droplet,
  ExternalLink,
  ChevronDown,
  RefreshCw,
  AlertTriangle
} from "lucide-react";

export function Navbar() {
  const pathname = usePathname();
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const { toast } = useToast();

  const [isMinting, setIsMinting] = useState(false);

  // Read USDC Balance
  const { data: usdcBalance, refetch: refetchBalance } = useReadContract({
    address: contracts.usdc as `0x${string}`,
    abi: mockUsdcAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
  });

  const { writeContractAsync } = useWriteContract();

  const handleMintFaucet = async () => {
    if (!address) {
      toast({
        type: "error",
        title: "Wallet Not Connected",
        message: "Connect your wallet first to receive test USDC.",
      });
      return;
    }

    try {
      setIsMinting(true);
      const hash = await writeContractAsync({
        address: contracts.usdc as `0x${string}`,
        abi: mockUsdcAbi,
        functionName: "mint",
        args: [address, BigInt(1_000 * 1e6)],
      });

      toast({
        type: "success",
        title: "1,000 USDC Minted!",
        message: "Test collateral has been deposited into your wallet.",
        hash,
      });

      setTimeout(() => refetchBalance(), 1000);
    } catch (err: any) {
      toast({
        type: "error",
        title: "Faucet Mint Failed",
        message: err.shortMessage || err.message,
      });
    } finally {
      setIsMinting(false);
    }
  };

  const navItems = [
    { name: "Markets", href: "/", icon: LayoutGrid },
    { name: "Trade", href: "/trade/1", icon: TrendingUp },
    { name: "LP Vaults", href: "/vault", icon: Vault },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/80 backdrop-blur-md">
      {/* Required Demo Banner */}
      <div className="bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-amber-500/20 border-b border-amber-500/20 px-4 py-1.5 text-center text-xs text-amber-300 font-medium flex items-center justify-center gap-1.5">
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
        <span>DEMO — mock oracle, test funds only. Perpetual futures for Real-World Assets.</span>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/20 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-lg tracking-tight text-white font-mono">Perpify</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-blue-500/10 border border-blue-500/30 text-blue-400">
                  RWA DEX
                </span>
              </div>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href.split("/")[1] ? `/${item.href.split("/")[1]}` : item.href);

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                    isActive
                      ? "bg-surface-card text-white border border-border"
                      : "text-gray-400 hover:text-gray-200 hover:bg-surface"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-3">
          {/* Faucet Button */}
          {isConnected && (
            <button
              onClick={handleMintFaucet}
              disabled={isMinting}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-xs font-semibold transition-colors disabled:opacity-50"
              title="Mint 1,000 Mock USDC testnet collateral"
            >
              <Droplet className={`w-3.5 h-3.5 ${isMinting ? "animate-spin" : ""}`} />
              <span>{isMinting ? "Minting..." : "Faucet (+1k USDC)"}</span>
            </button>
          )}

          {/* Wallet Balance Pill */}
          {isConnected && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-border text-xs">
              <span className="text-gray-400">USDC:</span>
              <span className="font-mono font-medium text-white">
                {usdcBalance !== undefined ? formatUSD(usdcBalance) : "$0.00"}
              </span>
            </div>
          )}

          {/* Connect / Account Button */}
          {isConnected ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-surface-card border border-border text-xs font-mono text-gray-200">
                <div className="w-2 h-2 rounded-full bg-profit animate-pulse" />
                <span>{shortenAddress(address)}</span>
              </div>
              <button
                onClick={() => disconnect()}
                className="px-2.5 py-1.5 rounded-lg text-xs text-gray-400 hover:text-white hover:bg-surface border border-transparent hover:border-border transition-colors"
              >
                Disconnect
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => connect({ connector: connectors[0] })}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-lg shadow-blue-500/20 transition-all hover:scale-[1.02]"
              >
                <Wallet className="w-4 h-4" />
                <span>Connect Wallet</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
