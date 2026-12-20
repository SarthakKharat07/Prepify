import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatUSD(val: number | string | bigint, decimals: number = 2): string {
  const num = typeof val === "bigint" ? Number(val) / 1e6 : Number(val);
  if (isNaN(num)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatPriceByMarket(marketId: number, priceBig: bigint | number): string {
  const num = typeof priceBig === "bigint" ? Number(priceBig) / 1e8 : Number(priceBig);
  if (isNaN(num)) return "0.00";
  if (marketId === 1) {
    // Stripe valuation ($70.00B)
    return `$${num.toFixed(2)}B`;
  } else if (marketId === 2) {
    // CPI (3.20%)
    return `${num.toFixed(2)}%`;
  } else if (marketId === 3) {
    // Austin housing (245.00 pts)
    return `${num.toFixed(2)} pts`;
  }
  return num.toFixed(2);
}

export function shortenAddress(address?: string): string {
  if (!address) return "";
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
