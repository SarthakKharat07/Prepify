// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../src/MockOracle.sol";

contract MockOracleTest is Test {
    MockOracle public oracle;
    address public owner = address(1);
    address public updater = address(2);
    address public attacker = address(3);

    uint256 public constant MARKET_STRIPE = 1;
    uint256 public constant INITIAL_PRICE = 70_00000000; // $70.00 (8 decimals)

    event PriceUpdated(uint256 indexed marketId, uint256 newPrice, uint256 timestamp);

    function setUp() public {
        vm.prank(owner);
        oracle = new MockOracle(updater);
    }

    function test_InitialState() public view {
        assertEq(oracle.authorizedUpdater(), updater);
        assertEq(oracle.owner(), owner);
    }

    function test_UpdaterCanSetPrice() public {
        vm.prank(updater);
        vm.expectEmit(true, false, false, true);
        emit PriceUpdated(MARKET_STRIPE, INITIAL_PRICE, block.timestamp);
        oracle.setPrice(MARKET_STRIPE, INITIAL_PRICE);

        (uint256 price, uint256 updatedAt) = oracle.getPrice(MARKET_STRIPE);
        assertEq(price, INITIAL_PRICE);
        assertEq(updatedAt, block.timestamp);
    }

    function test_OwnerCanSetPrice() public {
        vm.prank(owner);
        oracle.setPrice(MARKET_STRIPE, 75_00000000);

        (uint256 price, ) = oracle.getPrice(MARKET_STRIPE);
        assertEq(price, 75_00000000);
    }

    function test_UnauthorizedUserCannotSetPrice() public {
        vm.prank(attacker);
        vm.expectRevert(MockOracle.Unauthorized.selector);
        oracle.setPrice(MARKET_STRIPE, 100_00000000);
    }

    function test_CannotSetZeroPrice() public {
        vm.prank(updater);
        vm.expectRevert(MockOracle.InvalidPrice.selector);
        oracle.setPrice(MARKET_STRIPE, 0);
    }

    function test_BatchSetPrices() public {
        uint256[] memory marketIds = new uint256[](3);
        marketIds[0] = 1;
        marketIds[1] = 2;
        marketIds[2] = 3;

        uint256[] memory newPrices = new uint256[](3);
        newPrices[0] = 70_00000000;
        newPrices[1] = 3_20000000;
        newPrices[2] = 245_00000000;

        vm.prank(updater);
        oracle.setPricesBatch(marketIds, newPrices);

        (uint256 p1, ) = oracle.getPrice(1);
        (uint256 p2, ) = oracle.getPrice(2);
        (uint256 p3, ) = oracle.getPrice(3);

        assertEq(p1, 70_00000000);
        assertEq(p2, 3_20000000);
        assertEq(p3, 245_00000000);
    }

    function test_OwnerCanUpdateAuthorizedUpdater() public {
        address newUpdater = address(4);
        vm.prank(owner);
        oracle.setAuthorizedUpdater(newUpdater);
        assertEq(oracle.authorizedUpdater(), newUpdater);

        // Old updater can no longer update
        vm.prank(updater);
        vm.expectRevert(MockOracle.Unauthorized.selector);
        oracle.setPrice(MARKET_STRIPE, 70_00000000);

        // New updater can update
        vm.prank(newUpdater);
        oracle.setPrice(MARKET_STRIPE, 70_00000000);
        (uint256 price, ) = oracle.getPrice(MARKET_STRIPE);
        assertEq(price, 70_00000000);
    }
}
