// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/MockUSDC.sol";
import "../src/MockOracle.sol";
import "../src/LPVault.sol";
import "../src/PerpMarket.sol";
import "../src/PerpFactory.sol";

contract PerpMarketTest is Test {
    MockUSDC public usdc;
    MockOracle public oracle;
    PerpFactory public factory;
    PerpMarket public market;
    LPVault public vault;

    address public owner = address(1);
    address public updater = address(2);
    address public lpProvider = address(3);
    address public traderAlice = address(4); // Long trader
    address public traderBob = address(5);   // Short trader
    address public keeper = address(6);

    uint256 public constant MARKET_STRIPE = 1;
    uint256 public constant INITIAL_PRICE = 70_00000000; // $70.00 (8 decimals)

    function setUp() public {
        vm.startPrank(owner);

        // 1. Deploy Tokens & Oracle
        usdc = new MockUSDC();
        oracle = new MockOracle(updater);
        oracle.setPrice(MARKET_STRIPE, INITIAL_PRICE);

        // 2. Deploy Factory
        factory = new PerpFactory(address(usdc), address(oracle));

        // 3. Create Stripe Market
        (address marketAddr, address vaultAddr) = factory.createMarket(
            MARKET_STRIPE,
            "Stripe Valuation",
            "STRIPE-PERP",
            INITIAL_PRICE
        );
        market = PerpMarket(marketAddr);
        vault = LPVault(vaultAddr);

        vm.stopPrank();

        // 4. Fund test actors
        usdc.mint(lpProvider, 1_000_000 * 1e6); // $1,000,000 LP
        usdc.mint(traderAlice, 50_000 * 1e6);   // $50,000
        usdc.mint(traderBob, 50_000 * 1e6);     // $50,000

        // 5. Seed LP Vault with $100,000 liquidity
        vm.startPrank(lpProvider);
        usdc.approve(address(vault), 100_000 * 1e6);
        vault.deposit(100_000 * 1e6, lpProvider);
        vm.stopPrank();
    }

    // =========================================================================
    // 1. OPEN & CLOSE POSITION TESTS
    // =========================================================================

    function test_OpenLongPosition() public {
        uint256 collateral = 1_000 * 1e6; // $1,000 USDC
        uint256 leverage = 5;            // 5x

        vm.startPrank(traderAlice);
        usdc.approve(address(market), collateral);
        uint256 posId = market.openPosition(true, collateral, leverage);
        vm.stopPrank();

        PerpMarket.Position memory pos = market.getPosition(posId);
        assertTrue(pos.isOpen);
        assertTrue(pos.isLong);
        assertEq(pos.trader, traderAlice);
        assertEq(pos.leverage, 5);

        // Trading fee: 0.10% of 5,000 notional = $5.00
        // Net collateral: $1,000 - $5 = $995
        // Notional size: $995 * 5 = $4,975
        assertEq(pos.collateral, 995 * 1e6);
        assertEq(pos.notionalSize, 4_975 * 1e6);
        assertGt(pos.entryPrice, 0);

        // Verify Open Interest
        assertEq(market.totalLongOpenInterest(), 4_975 * 1e6);
        assertEq(market.totalShortOpenInterest(), 0);

        // Verify LP Vault received 70% of fee ($3.50)
        assertGt(vault.cumulativeTradingFees(), 0);
    }

    function test_OpenShortPosition() public {
        uint256 collateral = 1_000 * 1e6;
        uint256 leverage = 3;

        vm.startPrank(traderBob);
        usdc.approve(address(market), collateral);
        uint256 posId = market.openPosition(false, collateral, leverage);
        vm.stopPrank();

        PerpMarket.Position memory pos = market.getPosition(posId);
        assertTrue(pos.isOpen);
        assertFalse(pos.isLong);
        assertEq(pos.trader, traderBob);
        assertEq(pos.leverage, 3);
        assertEq(market.totalShortOpenInterest(), pos.notionalSize);
    }

    // =========================================================================
    // 2. PnL SIGN CORRECTNESS TESTS
    // =========================================================================

    function test_LongPnL_ProfitWhenPriceRises() public {
        // Open Long at $70
        vm.startPrank(traderAlice);
        usdc.approve(address(market), 1_000 * 1e6);
        uint256 posId = market.openPosition(true, 1_000 * 1e6, 5); // ~$5k notional
        vm.stopPrank();

        // Price rises by 10% to $77
        vm.prank(updater);
        oracle.setPrice(MARKET_STRIPE, 77_00000000);

        (int256 pnl, bool isProfit) = market.getUnrealizedPnL(posId);
        assertTrue(isProfit, "Long should be in profit when price increases");
        assertGt(pnl, 0, "PnL should be positive");

        // Close position
        uint256 balanceBefore = usdc.balanceOf(traderAlice);
        vm.prank(traderAlice);
        market.closePosition(posId);
        uint256 balanceAfter = usdc.balanceOf(traderAlice);

        // Trader should receive initial collateral plus profit minus closing fee
        assertGt(balanceAfter - balanceBefore, 995 * 1e6, "Trader payout must exceed collateral");
    }

    function test_LongPnL_LossWhenPriceDrops() public {
        // Open Long at $70
        vm.startPrank(traderAlice);
        usdc.approve(address(market), 1_000 * 1e6);
        uint256 posId = market.openPosition(true, 1_000 * 1e6, 5);
        vm.stopPrank();

        // Price drops by 5% to $66.50
        vm.prank(updater);
        oracle.setPrice(MARKET_STRIPE, 66_50000000);

        (int256 pnl, bool isProfit) = market.getUnrealizedPnL(posId);
        assertFalse(isProfit, "Long should be at a loss when price drops");
        assertLt(pnl, 0, "PnL should be negative");

        // Close position
        uint256 balanceBefore = usdc.balanceOf(traderAlice);
        vm.prank(traderAlice);
        market.closePosition(posId);
        uint256 balanceAfter = usdc.balanceOf(traderAlice);

        // Trader receives remaining collateral (less than $995)
        assertLt(balanceAfter - balanceBefore, 995 * 1e6);
        assertGt(balanceAfter - balanceBefore, 0);
    }

    function test_ShortPnL_ProfitWhenPriceDrops() public {
        // Open Short at $70
        vm.startPrank(traderBob);
        usdc.approve(address(market), 1_000 * 1e6);
        uint256 posId = market.openPosition(false, 1_000 * 1e6, 5);
        vm.stopPrank();

        // Price drops by 10% to $63.00
        vm.prank(updater);
        oracle.setPrice(MARKET_STRIPE, 63_00000000);

        (int256 pnl, bool isProfit) = market.getUnrealizedPnL(posId);
        assertTrue(isProfit, "Short should be in profit when price drops");
        assertGt(pnl, 0, "PnL should be positive");

        uint256 balanceBefore = usdc.balanceOf(traderBob);
        vm.prank(traderBob);
        market.closePosition(posId);
        uint256 balanceAfter = usdc.balanceOf(traderBob);

        assertGt(balanceAfter - balanceBefore, 995 * 1e6, "Short payout should exceed collateral");
    }

    function test_ShortPnL_LossWhenPriceRises() public {
        // Open Short at $70
        vm.startPrank(traderBob);
        usdc.approve(address(market), 1_000 * 1e6);
        uint256 posId = market.openPosition(false, 1_000 * 1e6, 5);
        vm.stopPrank();

        // Price rises by 5% to $73.50
        vm.prank(updater);
        oracle.setPrice(MARKET_STRIPE, 73_50000000);

        (int256 pnl, bool isProfit) = market.getUnrealizedPnL(posId);
        assertFalse(isProfit, "Short should be at a loss when price rises");
        assertLt(pnl, 0, "PnL should be negative");

        uint256 balanceBefore = usdc.balanceOf(traderBob);
        vm.prank(traderBob);
        market.closePosition(posId);
        uint256 balanceAfter = usdc.balanceOf(traderBob);

        assertLt(balanceAfter - balanceBefore, 995 * 1e6);
    }

    // =========================================================================
    // 3. LIQUIDATION TRIGGER TESTS
    // =========================================================================

    function test_LiquidationTrigger() public {
        // Alice opens 10x Long with $1,000 collateral at $70
        vm.startPrank(traderAlice);
        usdc.approve(address(market), 1_000 * 1e6);
        uint256 posId = market.openPosition(true, 1_000 * 1e6, 10);
        vm.stopPrank();

        PerpMarket.Position memory pos = market.getPosition(posId);
        uint256 liqPrice = market.getLiquidationPrice(posId);
        assertLt(liqPrice, pos.entryPrice);

        // Before price drops, position should NOT be liquidatable
        assertFalse(market.isLiquidatable(posId));

        // Attempting to liquidate non-liquidatable position must revert
        vm.prank(keeper);
        vm.expectRevert(PerpMarket.PositionNotLiquidatable.selector);
        market.liquidate(posId);

        // Price crashes by 12% to $61.60 (past the 9.5% threshold)
        vm.prank(updater);
        oracle.setPrice(MARKET_STRIPE, 61_60000000);

        // Now position is liquidatable
        assertTrue(market.isLiquidatable(posId));

        // Keeper executes liquidation
        uint256 keeperBalBefore = usdc.balanceOf(keeper);
        uint256 vaultBalBefore = usdc.balanceOf(address(vault));

        vm.prank(keeper);
        market.liquidate(posId);

        uint256 keeperBalAfter = usdc.balanceOf(keeper);
        uint256 vaultBalAfter = usdc.balanceOf(address(vault));

        // Position is now closed
        PerpMarket.Position memory closedPos = market.getPosition(posId);
        assertFalse(closedPos.isOpen);

        // Keeper was rewarded
        assertGt(keeperBalAfter - keeperBalBefore, 0, "Keeper should receive bounty");

        // Remaining collateral was transferred to LPVault
        assertGt(vaultBalAfter - vaultBalBefore, 0, "Vault should seize collateral");
    }

    // =========================================================================
    // 4. FUNDING RATE ACCRUAL TESTS
    // =========================================================================

    function test_FundingRateAccrual() public {
        // Alice opens large Long ($10,000)
        vm.startPrank(traderAlice);
        usdc.approve(address(market), 10_000 * 1e6);
        market.openPosition(true, 10_000 * 1e6, 2); // $20k Long OI
        vm.stopPrank();

        // Bob opens smaller Short ($2,000)
        vm.startPrank(traderBob);
        usdc.approve(address(market), 2_000 * 1e6);
        market.openPosition(false, 2_000 * 1e6, 2); // $4k Short OI
        vm.stopPrank();

        // Skew is positive (Longs > Shorts), so funding rate must be positive
        int256 rate = market.getCurrentFundingRatePerHourBps();
        assertGt(rate, 0, "Funding rate should be positive when Longs exceed Shorts");

        // Advance time by 2 hours
        vm.warp(block.timestamp + 2 hours);

        // Alice opens another trade or closes to trigger funding index update
        vm.startPrank(traderAlice);
        usdc.approve(address(market), 1_000 * 1e6);
        market.openPosition(true, 1_000 * 1e6, 1);
        vm.stopPrank();

        // Cumulative funding index must have increased
        assertGt(market.cumulativeFundingIndex(), 0);
    }

    // =========================================================================
    // 5. FACTORY REGISTRY TESTS
    // =========================================================================

    function test_FactoryRegistry() public view {
        assertEq(factory.getMarketCount(), 1);
        PerpFactory.MarketInfo memory info = factory.getMarket(MARKET_STRIPE);
        assertEq(info.name, "Stripe Valuation");
        assertEq(info.symbol, "STRIPE-PERP");
        assertEq(info.marketAddress, address(market));
        assertEq(info.vaultAddress, address(vault));

        PerpFactory.MarketInfo[] memory all = factory.getAllMarkets();
        assertEq(all.length, 1);
    }
}
