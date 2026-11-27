// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Script.sol";
import "../src/MockUSDC.sol";
import "../src/MockOracle.sol";
import "../src/PerpFactory.sol";
import "../src/PerpMarket.sol";
import "../src/LPVault.sol";

contract DeployScript is Script {
    // Default Anvil Account 0
    uint256 public deployerPrivateKey = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    address public deployer = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;

    // Authorized updater (Anvil Account 1 or Account 0)
    address public oracleUpdater = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;

    function run() external {
        // Read private key from env if provided
        try vm.envUint("PRIVATE_KEY") returns (uint256 key) {
            if (key != 0) {
                deployerPrivateKey = key;
                deployer = vm.addr(key);
                oracleUpdater = deployer;
            }
        } catch {}

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy MockUSDC
        MockUSDC usdc = new MockUSDC();

        // 2. Deploy MockOracle
        MockOracle oracle = new MockOracle(oracleUpdater);

        // 3. Deploy PerpFactory
        PerpFactory factory = new PerpFactory(address(usdc), address(oracle));

        // 4. Seed initial prices in Oracle (8 decimals)
        // Market 1: Stripe Valuation ($70B index = $70.00)
        oracle.setPrice(1, 70_00000000);
        // Market 2: US CPI YoY (3.20% print = 3.20)
        oracle.setPrice(2, 3_20000000);
        // Market 3: Austin Housing Index (245.0 index points = 245.00)
        oracle.setPrice(3, 245_00000000);

        // 5. Create 3 Seeded Markets
        (address stripeMarket, address stripeVault) = factory.createMarket(
            1,
            "Stripe Valuation",
            "STRIPE-PERP",
            70_00000000
        );

        (address cpiMarket, address cpiVault) = factory.createMarket(
            2,
            "US CPI YoY",
            "CPI-PERP",
            3_20000000
        );

        (address housingMarket, address housingVault) = factory.createMarket(
            3,
            "Austin Housing Index",
            "ATX-HOUSING-PERP",
            245_00000000
        );

        // 6. Deposit LP Liquidity into each vault ($500,000 per market)
        uint256 lpAmount = 500_000 * 1e6;
        usdc.approve(stripeVault, lpAmount);
        LPVault(stripeVault).deposit(lpAmount, deployer);

        usdc.approve(cpiVault, lpAmount);
        LPVault(cpiVault).deposit(lpAmount, deployer);

        usdc.approve(housingVault, lpAmount);
        LPVault(housingVault).deposit(lpAmount, deployer);

        // 7. Mint test funds for typical Anvil test accounts
        address anvilAccount1 = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;
        address anvilAccount2 = 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC;
        usdc.mint(deployer, 100_000 * 1e6);
        usdc.mint(anvilAccount1, 50_000 * 1e6);
        usdc.mint(anvilAccount2, 50_000 * 1e6);

        vm.stopBroadcast();

        // 8. Generate JSON output
        string memory json = "{\n";
        json = string.concat(json, '  "chainId": 31337,\n');
        json = string.concat(json, '  "usdc": "', vm.toString(address(usdc)), '",\n');
        json = string.concat(json, '  "oracle": "', vm.toString(address(oracle)), '",\n');
        json = string.concat(json, '  "factory": "', vm.toString(address(factory)), '",\n');
        json = string.concat(json, '  "markets": [\n');
        
        // Market 1
        json = string.concat(json, '    {\n');
        json = string.concat(json, '      "id": 1,\n');
        json = string.concat(json, '      "name": "Stripe Valuation",\n');
        json = string.concat(json, '      "symbol": "STRIPE-PERP",\n');
        json = string.concat(json, '      "marketAddress": "', vm.toString(stripeMarket), '",\n');
        json = string.concat(json, '      "vaultAddress": "', vm.toString(stripeVault), '",\n');
        json = string.concat(json, '      "initialPrice": 70.00,\n');
        json = string.concat(json, '      "priceDecimals": 8\n');
        json = string.concat(json, '    },\n');

        // Market 2
        json = string.concat(json, '    {\n');
        json = string.concat(json, '      "id": 2,\n');
        json = string.concat(json, '      "name": "US CPI YoY",\n');
        json = string.concat(json, '      "symbol": "CPI-PERP",\n');
        json = string.concat(json, '      "marketAddress": "', vm.toString(cpiMarket), '",\n');
        json = string.concat(json, '      "vaultAddress": "', vm.toString(cpiVault), '",\n');
        json = string.concat(json, '      "initialPrice": 3.20,\n');
        json = string.concat(json, '      "priceDecimals": 8\n');
        json = string.concat(json, '    },\n');

        // Market 3
        json = string.concat(json, '    {\n');
        json = string.concat(json, '      "id": 3,\n');
        json = string.concat(json, '      "name": "Austin Housing Index",\n');
        json = string.concat(json, '      "symbol": "ATX-HOUSING-PERP",\n');
        json = string.concat(json, '      "marketAddress": "', vm.toString(housingMarket), '",\n');
        json = string.concat(json, '      "vaultAddress": "', vm.toString(housingVault), '",\n');
        json = string.concat(json, '      "initialPrice": 245.00,\n');
        json = string.concat(json, '      "priceDecimals": 8\n');
        json = string.concat(json, '    }\n');

        json = string.concat(json, '  ]\n');
        json = string.concat(json, '}\n');

        // Write to deployments.json in contracts/
        try vm.writeFile("deployments.json", json) {
            console.log("Wrote deployments.json");
        } catch {}

        // Also attempt to write directly to frontend config & oracle service config if dirs exist
        try vm.writeFile("../frontend/src/config/contracts.json", json) {
            console.log("Wrote frontend/src/config/contracts.json");
        } catch {}

        try vm.writeFile("../oracle-service/config.json", json) {
            console.log("Wrote oracle-service/config.json");
        } catch {}

        console.log("=== Perpify Deployment Complete ===");
        console.log("MockUSDC:", address(usdc));
        console.log("MockOracle:", address(oracle));
        console.log("PerpFactory:", address(factory));
        console.log("Stripe Market:", stripeMarket);
        console.log("CPI Market:", cpiMarket);
        console.log("Austin Housing Market:", housingMarket);
    }
}
