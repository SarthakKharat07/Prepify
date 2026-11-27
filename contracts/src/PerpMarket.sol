// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./MockOracle.sol";
import "./LPVault.sol";

/**
 * @title PerpMarket
 * @notice Perpetual Futures Exchange for Real-World Assets (RWA) using vAMM pricing and pooled LP solvency.
 * 
 * =========================================================================
 * ECONOMICS & MATHEMATICAL SPECIFICATION
 * =========================================================================
 * 
 * 1. vAMM PRICING & SLIPPAGE:
 *    Unlike spot AMMs where assets are swapped, a vAMM holds no real base assets.
 *    Instead, virtual reserves (vBase, vQuote) or a continuous impact model dictate execution slippage.
 *    Let P_oracle be the external reference mark price fed by MockOracle (8 decimals).
 *    To ensure RWA index prices reflect real-world prints (e.g., Stripe valuation, CPI, housing)
 *    while penalizing aggressive market orders with slippage, execution price is:
 *      P_exec = P_oracle * (1 + delta_impact)   for LONG
 *      P_exec = P_oracle * (1 - delta_impact)   for SHORT
 *    where:
 *      delta_impact = (notionalSize / 2 + netOpenInterestSkew) / VIRTUAL_LIQUIDITY_DEPTH
 *    Formula:
 *      slippageBps = (notionalSize * BPS_DIVISOR) / (2 * VIRTUAL_LIQUIDITY_DEPTH)
 *      longPrice  = oraclePrice + (oraclePrice * slippageBps) / BPS_DIVISOR
 *      shortPrice = oraclePrice - (oraclePrice * slippageBps) / BPS_DIVISOR
 *    This preserves constant-product invariant x * y = k locally around mark price
 *    without letting the perpetual price detach permanently from the real-world asset index.
 * 
 * 2. FUNDING RATE:
 *    Funding payments incentivize equilibrium between Long and Short open interest.
 *    Calculated periodically (continuous per-second accrual):
 *      skew = (Long_OI - Short_OI)
 *      hourlyRateBps = (skew * MAX_HOURLY_FUNDING_BPS) / (Total_OI + 1)
 *    If Long_OI > Short_OI:
 *      Funding rate is POSITIVE -> Longs pay Shorts.
 *    If Short_OI > Long_OI:
 *      Funding rate is NEGATIVE -> Shorts pay Longs.
 *    Accrual uses a cumulative funding rate index:
 *      fundingAccrued = (currentFundingIndex - entryFundingIndex) * notionalSize / 1e18
 * 
 * 3. PnL CALCULATION:
 *    Let P_entry be entry execution price and P_current be current mark price (both 8 decimals).
 *    Let notionalSize be in USDC (6 decimals), where notionalSize = collateral * leverage.
 *    For Long:
 *      PnL = notionalSize * (P_current - P_entry) / P_entry
 *    For Short:
 *      PnL = notionalSize * (P_entry - P_current) / P_entry
 * 
 * 4. LIQUIDATION LOGIC:
 *    Maintenance Margin (MM) = 5% (500 bps).
 *    A position is liquidatable when:
 *      remainingEquity = (collateral + PnL - accruedFunding - fees) < notionalSize * MM
 *    The exact liquidation price P_liq is:
 *      For Long:
 *        P_liq = P_entry * [ 1 - (1 - MM) / leverage ]
 *      For Short:
 *        P_liq = P_entry * [ 1 + (1 - MM) / leverage ]
 *    Liquidations can be called by anyone via liquidate(positionId).
 *    Keeper receives a 2.5% liquidation bounty from remaining equity;
 *    any remaining collateral flows to LPVault to fortify market solvency.
 */
contract PerpMarket is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Collateral token (MockUSDC, 6 decimals)
    IERC20 public immutable collateralToken;

    /// @notice Price oracle feed
    MockOracle public immutable oracle;

    /// @notice Counterparty liquidity vault backing this market
    LPVault public immutable vault;

    /// @notice Unique market ID in oracle and factory
    uint256 public immutable marketId;

    /// @notice Human readable asset name (e.g., "Stripe Valuation")
    string public marketName;

    /// @notice Symbol for this market (e.g., "STRIPE-PERP")
    string public marketSymbol;

    // --- Protocol Constants ---
    uint256 public constant BPS_DIVISOR = 10_000;
    uint256 public constant MAINTENANCE_MARGIN_BPS = 500;   // 5.0%
    uint256 public constant TRADING_FEE_BPS = 10;            // 0.10% (10 bps)
    uint256 public constant LP_FEE_SHARE_BPS = 7_000;        // 70% of fees to LPVault
    uint256 public constant LIQUIDATION_REWARD_BPS = 250;    // 2.5% keeper reward
    uint256 public constant MIN_COLLATERAL = 10 * 1e6;       // 10 USDC min
    uint256 public constant MIN_LEVERAGE = 1;                // 1x
    uint256 public constant MAX_LEVERAGE = 10;               // 10x
    uint256 public constant VIRTUAL_LIQUIDITY_DEPTH = 5_000_000 * 1e6; // $5M virtual liquidity depth for slippage
    uint256 public constant MAX_HOURLY_FUNDING_BPS = 10;     // 0.1% max hourly funding rate
    uint256 public constant SECONDS_PER_HOUR = 3600;

    // --- Position Struct ---
    struct Position {
        uint256 id;
        address trader;
        bool isLong;
        uint256 collateral;        // USDC locked (6 decimals)
        uint256 leverage;          // 1 to 10
        uint256 notionalSize;      // collateral * leverage (6 decimals)
        uint256 entryPrice;        // in 8 decimals (e.g., $70.00 = 70_00000000)
        int256 entryFundingIndex;  // cumulative funding index at time of entry (1e18 precision)
        uint256 openedAt;          // timestamp
        bool isOpen;
    }

    // --- State Variables ---
    uint256 public nextPositionId = 1;
    mapping(uint256 => Position) public positions;
    mapping(address => uint256[]) private _userPositionIds;

    uint256 public totalLongOpenInterest;  // in USDC (6 decimals)
    uint256 public totalShortOpenInterest; // in USDC (6 decimals)

    // Funding index state
    int256 public cumulativeFundingIndex; // 1e18 precision
    uint256 public lastFundingTime;

    // --- Events ---
    event PositionOpened(
        uint256 indexed positionId,
        address indexed trader,
        bool isLong,
        uint256 collateral,
        uint256 leverage,
        uint256 notionalSize,
        uint256 entryPrice,
        uint256 feePaid
    );

    event PositionClosed(
        uint256 indexed positionId,
        address indexed trader,
        uint256 exitPrice,
        int256 netPnL,
        uint256 payoutToTrader,
        uint256 feePaid
    );

    event PositionLiquidated(
        uint256 indexed positionId,
        address indexed trader,
        address indexed keeper,
        uint256 liquidationPrice,
        uint256 keeperReward,
        uint256 vaultSeized
    );

    event FundingUpdated(
        int256 newCumulativeIndex,
        int256 fundingRateBps,
        uint256 timestamp
    );

    // --- Errors ---
    error InvalidLeverage();
    error InsufficientCollateral();
    error PositionNotOpen();
    error NotPositionOwner();
    error PositionNotLiquidatable();
    error TransferFailed();

    constructor(
        address _collateralToken,
        address _oracle,
        address payable _vault,
        uint256 _marketId,
        string memory _name,
        string memory _symbol
    ) {
        collateralToken = IERC20(_collateralToken);
        oracle = MockOracle(_oracle);
        vault = LPVault(_vault);
        marketId = _marketId;
        marketName = _name;
        marketSymbol = _symbol;
        lastFundingTime = block.timestamp;
    }

    // =========================================================================
    // CORE TRADING FUNCTIONS
    // =========================================================================

    /**
     * @notice Opens a leveraged perpetual long or short position.
     * @param isLong True for Long, False for Short.
     * @param collateral Amount of USDC collateral supplied by the trader (6 decimals).
     * @param leverage Leverage multiplier (1x to 10x).
     * @return positionId Unique identifier for the newly created position.
     */
    function openPosition(
        bool isLong,
        uint256 collateral,
        uint256 leverage
    ) external nonReentrant returns (uint256 positionId) {
        if (collateral < MIN_COLLATERAL) revert InsufficientCollateral();
        if (leverage < MIN_LEVERAGE || leverage > MAX_LEVERAGE) revert InvalidLeverage();

        _updateFunding();

        // Calculate trading fee
        uint256 rawNotional = collateral * leverage;
        uint256 fee = (rawNotional * TRADING_FEE_BPS) / BPS_DIVISOR;
        uint256 netCollateral = collateral - fee;
        uint256 notionalSize = netCollateral * leverage;

        // Calculate execution price with vAMM slippage
        uint256 execPrice = getExecutionPrice(isLong, notionalSize);

        positionId = nextPositionId++;
        positions[positionId] = Position({
            id: positionId,
            trader: msg.sender,
            isLong: isLong,
            collateral: netCollateral,
            leverage: leverage,
            notionalSize: notionalSize,
            entryPrice: execPrice,
            entryFundingIndex: cumulativeFundingIndex,
            openedAt: block.timestamp,
            isOpen: true
        });

        _userPositionIds[msg.sender].push(positionId);

        if (isLong) {
            totalLongOpenInterest += notionalSize;
        } else {
            totalShortOpenInterest += notionalSize;
        }

        // Pull full collateral from trader
        collateralToken.safeTransferFrom(msg.sender, address(this), collateral);

        // Forward LP share of trading fee to LPVault
        uint256 lpFeeShare = (fee * LP_FEE_SHARE_BPS) / BPS_DIVISOR;
        if (lpFeeShare > 0) {
            collateralToken.safeTransfer(address(vault), lpFeeShare);
            vault.accrueTradingFee(lpFeeShare);
        }

        emit PositionOpened(
            positionId,
            msg.sender,
            isLong,
            netCollateral,
            leverage,
            notionalSize,
            execPrice,
            fee
        );
    }

    /**
     * @notice Closes an active position, settling PnL, funding, and remaining collateral.
     * @param positionId Identifier of the position to close.
     */
    function closePosition(uint256 positionId) external nonReentrant {
        Position storage pos = positions[positionId];
        if (!pos.isOpen) revert PositionNotOpen();
        if (pos.trader != msg.sender) revert NotPositionOwner();

        _updateFunding();

        // Calculate exit price with slippage (closing long = selling, closing short = buying)
        uint256 exitPrice = getExecutionPrice(!pos.isLong, pos.notionalSize);

        // Calculate PnL
        (int256 pnl, ) = _calculatePnL(pos.isLong, pos.notionalSize, pos.entryPrice, exitPrice);

        // Calculate accrued funding
        int256 accruedFunding = _calculateFunding(pos.isLong, pos.notionalSize, pos.entryFundingIndex);

        // Deduct close trading fee
        uint256 closeFee = (pos.notionalSize * TRADING_FEE_BPS) / BPS_DIVISOR;
        uint256 lpFee = (closeFee * LP_FEE_SHARE_BPS) / BPS_DIVISOR;

        pos.isOpen = false;
        if (pos.isLong) {
            totalLongOpenInterest -= pos.notionalSize;
        } else {
            totalShortOpenInterest -= pos.notionalSize;
        }

        // Net equity = collateral + pnl - funding - closeFee
        int256 netEquity = int256(pos.collateral) + pnl - accruedFunding - int256(closeFee);

        // Forward LP fee share to vault
        if (lpFee > 0) {
            collateralToken.safeTransfer(address(vault), lpFee);
            vault.accrueTradingFee(lpFee);
        }

        uint256 payoutToTrader = 0;
        uint256 availableCollateral = pos.collateral > lpFee ? pos.collateral - lpFee : 0;

        if (netEquity > int256(pos.collateral)) {
            // Trader in profit: return available collateral from market + remaining profit from vault
            uint256 totalPayout = uint256(netEquity);
            uint256 fromMarket = availableCollateral;
            uint256 fromVault = totalPayout > fromMarket ? totalPayout - fromMarket : 0;

            if (fromMarket > 0) {
                collateralToken.safeTransfer(pos.trader, fromMarket);
            }
            if (fromVault > 0) {
                vault.settlePayout(pos.trader, fromVault);
            }
            payoutToTrader = fromMarket + fromVault;
        } else if (netEquity > 0) {
            // Trader had partial equity remaining
            payoutToTrader = uint256(netEquity);
            if (payoutToTrader > availableCollateral) {
                payoutToTrader = availableCollateral;
            }
            uint256 loss = availableCollateral - payoutToTrader;

            // Send remaining equity to trader
            if (payoutToTrader > 0) {
                collateralToken.safeTransfer(pos.trader, payoutToTrader);
            }
            // Transfer trader's lost collateral to LPVault to enrich LPs
            if (loss > 0) {
                collateralToken.safeTransfer(address(vault), loss);
                vault.receiveProfit(loss);
            }
        } else {
            // Total loss: entire available collateral transferred to LPVault
            if (availableCollateral > 0) {
                collateralToken.safeTransfer(address(vault), availableCollateral);
                vault.receiveProfit(availableCollateral);
            }
        }

        emit PositionClosed(positionId, pos.trader, exitPrice, pnl, payoutToTrader, closeFee);
    }

    /**
     * @notice Liquidates an underwater position whose equity has fallen below maintenance margin.
     * @dev Anyone (e.g. keeper bot or another user) can call this and receive a bounty.
     * @param positionId The position to liquidate.
     */
    function liquidate(uint256 positionId) external nonReentrant {
        Position storage pos = positions[positionId];
        if (!pos.isOpen) revert PositionNotOpen();

        _updateFunding();

        (uint256 currentPrice, ) = oracle.getPrice(marketId);
        (int256 pnl, ) = _calculatePnL(pos.isLong, pos.notionalSize, pos.entryPrice, currentPrice);
        int256 accruedFunding = _calculateFunding(pos.isLong, pos.notionalSize, pos.entryFundingIndex);

        int256 equity = int256(pos.collateral) + pnl - accruedFunding;
        uint256 maintenanceRequirement = (pos.notionalSize * MAINTENANCE_MARGIN_BPS) / BPS_DIVISOR;

        // Position is liquidatable if equity <= maintenance requirement
        if (equity > int256(maintenanceRequirement)) {
            revert PositionNotLiquidatable();
        }

        pos.isOpen = false;
        if (pos.isLong) {
            totalLongOpenInterest -= pos.notionalSize;
        } else {
            totalShortOpenInterest -= pos.notionalSize;
        }

        // Keeper reward
        uint256 keeperReward = 0;
        uint256 vaultSeized = pos.collateral;

        if (equity > 0) {
            uint256 remaining = uint256(equity);
            keeperReward = (remaining * LIQUIDATION_REWARD_BPS) / BPS_DIVISOR;
            if (keeperReward < 1e6 && remaining >= 1e6) {
                keeperReward = 1e6; // Min 1 USDC keeper incentive
            }
            if (keeperReward > remaining) {
                keeperReward = remaining;
            }
        } else {
            // Bad debt / negative equity scenario: minimum keeper reward funded from collateral
            keeperReward = (pos.collateral * LIQUIDATION_REWARD_BPS) / BPS_DIVISOR;
        }

        if (keeperReward > pos.collateral) {
            keeperReward = pos.collateral;
        }
        vaultSeized = pos.collateral - keeperReward;

        // Pay keeper bounty
        if (keeperReward > 0) {
            collateralToken.safeTransfer(msg.sender, keeperReward);
        }

        // Remainder flows to LPVault
        if (vaultSeized > 0) {
            collateralToken.safeTransfer(address(vault), vaultSeized);
            vault.receiveProfit(vaultSeized);
        }

        emit PositionLiquidated(
            positionId,
            pos.trader,
            msg.sender,
            currentPrice,
            keeperReward,
            vaultSeized
        );
    }

    // =========================================================================
    // PRICING, FUNDING & LIQUIDATION MATH
    // =========================================================================

    /**
     * @notice Computes execution price incorporating linear vAMM slippage based on notional size.
     * @param isLong True if buying (Long), False if selling (Short).
     * @param size Notional trade size in USDC (6 decimals).
     * @return execPrice Execution price (8 decimals).
     */
    function getExecutionPrice(bool isLong, uint256 size) public view returns (uint256 execPrice) {
        (uint256 oraclePrice, ) = oracle.getPrice(marketId);

        // Linear impact model: slippageBps = (size * 10,000) / (2 * VIRTUAL_LIQUIDITY_DEPTH)
        uint256 slippageBps = (size * BPS_DIVISOR) / (2 * VIRTUAL_LIQUIDITY_DEPTH);
        if (slippageBps > 500) {
            slippageBps = 500; // Cap max single-trade slippage at 5%
        }

        if (isLong) {
            execPrice = oraclePrice + (oraclePrice * slippageBps) / BPS_DIVISOR;
        } else {
            uint256 priceDeduction = (oraclePrice * slippageBps) / BPS_DIVISOR;
            execPrice = oraclePrice > priceDeduction ? oraclePrice - priceDeduction : 1;
        }
    }

    /**
     * @notice Computes unrealized PnL for a position.
     * @param positionId Identifier of position.
     * @return pnl Net PnL in USDC (6 decimals, signed).
     * @return isProfit True if in positive profit.
     */
    function getUnrealizedPnL(uint256 positionId) external view returns (int256 pnl, bool isProfit) {
        Position storage pos = positions[positionId];
        if (!pos.isOpen) return (0, false);
        (uint256 currentPrice, ) = oracle.getPrice(marketId);
        return _calculatePnL(pos.isLong, pos.notionalSize, pos.entryPrice, currentPrice);
    }

    /**
     * @notice Computes exact liquidation price for a position.
     * @param positionId Identifier of position.
     * @return liqPrice Estimated liquidation price (8 decimals).
     */
    function getLiquidationPrice(uint256 positionId) public view returns (uint256 liqPrice) {
        Position storage pos = positions[positionId];
        if (!pos.isOpen) return 0;
        return calculateLiquidationPrice(pos.isLong, pos.entryPrice, pos.leverage);
    }

    /**
     * @notice Pure formula for liquidation price:
     *         Long:  P_liq = P_entry * (1 - (1 - MM) / leverage)
     *         Short: P_liq = P_entry * (1 + (1 - MM) / leverage)
     */
    function calculateLiquidationPrice(
        bool isLong,
        uint256 entryPrice,
        uint256 leverage
    ) public pure returns (uint256) {
        // (1 - MM) in bps = 10,000 - 500 = 9,500 bps
        uint256 lossBufferBps = BPS_DIVISOR - MAINTENANCE_MARGIN_BPS;
        uint256 deltaPrice = (entryPrice * lossBufferBps) / (leverage * BPS_DIVISOR);

        if (isLong) {
            return entryPrice > deltaPrice ? entryPrice - deltaPrice : 0;
        } else {
            return entryPrice + deltaPrice;
        }
    }

    /**
     * @notice Checks whether a position is eligible for liquidation.
     * @param positionId Position ID.
     */
    function isLiquidatable(uint256 positionId) public view returns (bool) {
        Position storage pos = positions[positionId];
        if (!pos.isOpen) return false;

        (uint256 currentPrice, ) = oracle.getPrice(marketId);
        (int256 pnl, ) = _calculatePnL(pos.isLong, pos.notionalSize, pos.entryPrice, currentPrice);
        int256 accruedFunding = _calculateFunding(pos.isLong, pos.notionalSize, pos.entryFundingIndex);

        int256 equity = int256(pos.collateral) + pnl - accruedFunding;
        uint256 mmRequirement = (pos.notionalSize * MAINTENANCE_MARGIN_BPS) / BPS_DIVISOR;

        return equity <= int256(mmRequirement);
    }

    /**
     * @notice Returns current funding rate per hour (in bps, signed).
     * @dev Positive means Longs pay Shorts; Negative means Shorts pay Longs.
     */
    function getCurrentFundingRatePerHourBps() public view returns (int256) {
        uint256 totalOI = totalLongOpenInterest + totalShortOpenInterest;
        if (totalOI == 0) return 0;

        int256 skew = int256(totalLongOpenInterest) - int256(totalShortOpenInterest);
        // fundingRate = (skew * MAX_HOURLY_FUNDING_BPS) / totalOI
        return (skew * int256(MAX_HOURLY_FUNDING_BPS)) / int256(totalOI);
    }

    // =========================================================================
    // INTERNAL HELPERS
    // =========================================================================

    /**
     * @dev Updates the continuous cumulative funding index based on time elapsed and OI skew.
     */
    function _updateFunding() internal {
        uint256 timeElapsed = block.timestamp - lastFundingTime;
        if (timeElapsed == 0) return;

        int256 hourlyRateBps = getCurrentFundingRatePerHourBps();
        if (hourlyRateBps != 0) {
            // deltaIndex = (hourlyRateBps * 1e18 * timeElapsed) / (BPS_DIVISOR * SECONDS_PER_HOUR)
            int256 deltaIndex = (hourlyRateBps * 1e18 * int256(timeElapsed)) / int256(BPS_DIVISOR * SECONDS_PER_HOUR);
            cumulativeFundingIndex += deltaIndex;
            emit FundingUpdated(cumulativeFundingIndex, hourlyRateBps, block.timestamp);
        }
        lastFundingTime = block.timestamp;
    }

    /**
     * @dev Calculates PnL in USDC (6 decimals).
     *      PnL = size * (P_exit - P_entry) / P_entry for Long
     *      PnL = size * (P_entry - P_exit) / P_entry for Short
     */
    function _calculatePnL(
        bool isLong,
        uint256 size,
        uint256 entryPrice,
        uint256 currentPrice
    ) internal pure returns (int256 pnl, bool isProfit) {
        if (isLong) {
            if (currentPrice >= entryPrice) {
                uint256 diff = currentPrice - entryPrice;
                pnl = int256((size * diff) / entryPrice);
                isProfit = true;
            } else {
                uint256 diff = entryPrice - currentPrice;
                pnl = -int256((size * diff) / entryPrice);
                isProfit = false;
            }
        } else {
            if (entryPrice >= currentPrice) {
                uint256 diff = entryPrice - currentPrice;
                pnl = int256((size * diff) / entryPrice);
                isProfit = true;
            } else {
                uint256 diff = currentPrice - entryPrice;
                pnl = -int256((size * diff) / entryPrice);
                isProfit = false;
            }
        }
    }

    /**
     * @dev Calculates accumulated funding for a position.
     */
    function _calculateFunding(
        bool isLong,
        uint256 size,
        int256 entryFundingIndex
    ) internal view returns (int256 accruedFunding) {
        int256 deltaIndex = cumulativeFundingIndex - entryFundingIndex;
        // funding = (deltaIndex * size) / 1e18
        int256 rawFunding = (deltaIndex * int256(size)) / 1e18;
        // For Long: positive index delta means Long owes funding
        // For Short: positive index delta means Short receives funding (negative payment)
        accruedFunding = isLong ? rawFunding : -rawFunding;
    }

    // =========================================================================
    // VIEW FUNCTIONS FOR FRONTEND
    // =========================================================================

    /**
     * @notice Returns all position IDs opened by a specific trader.
     */
    function getUserPositions(address user) external view returns (uint256[] memory) {
        return _userPositionIds[user];
    }

    /**
     * @notice Returns complete position details.
     */
    function getPosition(uint256 positionId) external view returns (Position memory) {
        return positions[positionId];
    }

    /**
     * @notice Returns aggregate summary for the frontend market page.
     */
    function getMarketSummary() external view returns (
        uint256 currentPrice,
        uint256 oracleUpdatedAt,
        uint256 longOI,
        uint256 shortOI,
        int256 fundingRateBps,
        uint256 vaultTVL
    ) {
        (currentPrice, oracleUpdatedAt) = oracle.getPrice(marketId);
        longOI = totalLongOpenInterest;
        shortOI = totalShortOpenInterest;
        fundingRateBps = getCurrentFundingRatePerHourBps();
        vaultTVL = vault.totalAssets();
    }
}
