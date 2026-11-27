// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/MockUSDC.sol";
import "../src/LPVault.sol";

contract LPVaultTest is Test {
    MockUSDC public usdc;
    LPVault public vault;

    address public owner = address(1);
    address public market = address(2);
    address public alice = address(3);
    address public bob = address(4);

    function setUp() public {
        vm.startPrank(owner);
        usdc = new MockUSDC();
        vault = new LPVault(address(usdc), "Perpify Stripe LP", "pLP-STRIPE");
        vault.setMarket(market);
        vm.stopPrank();

        // Mint USDC to Alice and Bob
        usdc.mint(alice, 10_000 * 1e6); // $10,000
        usdc.mint(bob, 10_000 * 1e6);   // $10,000
        usdc.mint(market, 50_000 * 1e6);// $50,000 for market operations
    }

    function test_InitialDeposit() public {
        vm.startPrank(alice);
        usdc.approve(address(vault), 1_000 * 1e6);
        uint256 shares = vault.deposit(1_000 * 1e6, alice);
        vm.stopPrank();

        // 1,000 USDC * 1e12 = 1,000e18 shares
        assertEq(shares, 1_000 * 1e18);
        assertEq(vault.balanceOf(alice), 1_000 * 1e18);
        assertEq(vault.totalAssets(), 1_000 * 1e6);
        assertEq(vault.getSharePrice(), 1e18); // $1.00
    }

    function test_TradingFeesIncreaseSharePrice() public {
        // Alice deposits $1,000
        vm.startPrank(alice);
        usdc.approve(address(vault), 1_000 * 1e6);
        vault.deposit(1_000 * 1e6, alice);
        vm.stopPrank();

        assertEq(vault.getSharePrice(), 1e18);

        // Market accrues $100 in trading fees
        vm.startPrank(market);
        usdc.transfer(address(vault), 100 * 1e6);
        vault.accrueTradingFee(100 * 1e6);
        vm.stopPrank();

        // Total assets now $1,100, supply 1,000 shares
        // Share price should now be $1.10 (1.1 * 1e18)
        assertEq(vault.totalAssets(), 1_100 * 1e6);
        assertEq(vault.getSharePrice(), 11 * 1e17);

        // Bob deposits $1,100 at $1.10/share -> should receive 1,000 shares
        vm.startPrank(bob);
        usdc.approve(address(vault), 1_100 * 1e6);
        uint256 bobShares = vault.deposit(1_100 * 1e6, bob);
        vm.stopPrank();

        assertEq(bobShares, 1_000 * 1e18);
    }

    function test_WithdrawalReturnsProportionateAssets() public {
        // Alice deposits $1,000
        vm.startPrank(alice);
        usdc.approve(address(vault), 1_000 * 1e6);
        uint256 shares = vault.deposit(1_000 * 1e6, alice);
        vm.stopPrank();

        // Accrue $200 fees from market
        vm.startPrank(market);
        usdc.transfer(address(vault), 200 * 1e6);
        vault.accrueTradingFee(200 * 1e6);
        vm.stopPrank();

        // Alice withdraws all shares -> should get $1,200 USDC back
        uint256 balBefore = usdc.balanceOf(alice);
        vm.startPrank(alice);
        uint256 assetsReceived = vault.withdraw(shares, alice);
        vm.stopPrank();

        assertEq(assetsReceived, 1_200 * 1e6);
        assertEq(usdc.balanceOf(alice) - balBefore, 1_200 * 1e6);
        assertEq(vault.balanceOf(alice), 0);
        assertEq(vault.totalAssets(), 0);
    }

    function test_OnlyMarketCanAccrueFeeOrSettlePayout() public {
        vm.prank(alice);
        vm.expectRevert(LPVault.OnlyMarket.selector);
        vault.accrueTradingFee(100 * 1e6);

        vm.prank(alice);
        vm.expectRevert(LPVault.OnlyMarket.selector);
        vault.settlePayout(alice, 100 * 1e6);
    }
}
