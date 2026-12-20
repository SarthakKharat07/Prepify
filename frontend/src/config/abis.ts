import { parseAbi } from "viem";

export const mockUsdcAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function mint(address to, uint256 amount) external"
]);

export const mockOracleAbi = parseAbi([
  "function getPrice(uint256 marketId) view returns (uint256 price, uint256 updatedAt)",
  "function prices(uint256) view returns (uint256)",
  "function lastUpdatedAt(uint256) view returns (uint256)",
  "function setPrice(uint256 marketId, uint256 newPrice) external",
  "event PriceUpdated(uint256 indexed marketId, uint256 newPrice, uint256 timestamp)"
]);

export const perpFactoryAbi = parseAbi([
  "function getMarket(uint256 marketId) view returns ((uint256 marketId, string name, string symbol, address marketAddress, address vaultAddress, uint256 createdAt))",
  "function getAllMarkets() view returns ((uint256 marketId, string name, string symbol, address marketAddress, address vaultAddress, uint256 createdAt)[])",
  "function getMarketCount() view returns (uint256)"
]);

export const perpMarketAbi = parseAbi([
  "function openPosition(bool isLong, uint256 collateral, uint256 leverage) returns (uint256 positionId)",
  "function closePosition(uint256 positionId) external",
  "function liquidate(uint256 positionId) external",
  "function getExecutionPrice(bool isLong, uint256 size) view returns (uint256)",
  "function getUnrealizedPnL(uint256 positionId) view returns (int256 pnl, bool isProfit)",
  "function getLiquidationPrice(uint256 positionId) view returns (uint256)",
  "function isLiquidatable(uint256 positionId) view returns (bool)",
  "function getPosition(uint256 positionId) view returns ((uint256 id, address trader, bool isLong, uint256 collateral, uint256 leverage, uint256 notionalSize, uint256 entryPrice, int256 entryFundingIndex, uint256 openedAt, bool isOpen))",
  "function getUserPositions(address user) view returns (uint256[])",
  "function getMarketSummary() view returns (uint256 currentPrice, uint256 oracleUpdatedAt, uint256 longOI, uint256 shortOI, int256 fundingRateBps, uint256 vaultTVL)",
  "function getCurrentFundingRatePerHourBps() view returns (int256)",
  "function totalLongOpenInterest() view returns (uint256)",
  "function totalShortOpenInterest() view returns (uint256)",
  "function marketName() view returns (string)",
  "function marketSymbol() view returns (string)",
  "event PositionOpened(uint256 indexed positionId, address indexed trader, bool isLong, uint256 collateral, uint256 leverage, uint256 notionalSize, uint256 entryPrice, uint256 feePaid)",
  "event PositionClosed(uint256 indexed positionId, address indexed trader, uint256 exitPrice, int256 netPnL, uint256 payoutToTrader, uint256 feePaid)",
  "event PositionLiquidated(uint256 indexed positionId, address indexed trader, address indexed keeper, uint256 liquidationPrice, uint256 keeperReward, uint256 vaultSeized)"
]);

export const lpVaultAbi = parseAbi([
  "function deposit(uint256 assets, address receiver) returns (uint256 shares)",
  "function withdraw(uint256 shares, address receiver) returns (uint256 assets)",
  "function totalAssets() view returns (uint256)",
  "function getSharePrice() view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function cumulativeTradingFees() view returns (uint256)",
  "event Deposit(address indexed caller, address indexed owner, uint256 assets, uint256 shares)",
  "event Withdraw(address indexed caller, address indexed receiver, address indexed owner, uint256 assets, uint256 shares)",
  "event FeeAccrued(uint256 feeAmount, uint256 newTotalFees)"
]);
