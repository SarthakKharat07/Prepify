// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";
import "./PerpMarket.sol";
import "./LPVault.sol";
import "./MockOracle.sol";

/**
 * @title PerpFactory
 * @notice Central registry and factory deploying and managing RWA perpetual futures markets and LP vaults.
 */
contract PerpFactory is Ownable {
    /// @notice Collateral token used across all markets (MockUSDC)
    address public immutable collateralToken;

    /// @notice Oracle feed contract
    address public immutable oracle;

    struct MarketInfo {
        uint256 marketId;
        string name;
        string symbol;
        address marketAddress;
        address vaultAddress;
        uint256 createdAt;
    }

    /// @notice Mapping from marketId to MarketInfo
    mapping(uint256 => MarketInfo) public markets;

    /// @notice Array of all registered market IDs
    uint256[] public marketIds;

    event MarketCreated(
        uint256 indexed marketId,
        string name,
        string symbol,
        address marketAddress,
        address vaultAddress,
        uint256 initialPrice
    );

    error MarketAlreadyExists();
    error MarketNotFound();

    constructor(address _collateralToken, address _oracle) Ownable(msg.sender) {
        if (_collateralToken == address(0) || _oracle == address(0)) revert MarketNotFound();
        collateralToken = _collateralToken;
        oracle = _oracle;
    }

    /**
     * @notice Deploys a new PerpMarket along with its dedicated LPVault.
     * @param marketId Unique ID for the market.
     * @param name Name of the RWA market (e.g. "Stripe Valuation").
     * @param symbol Trading symbol (e.g. "STRIPE-PERP").
     * @param initialPrice Initial oracle price formatted to 8 decimals.
     * @return marketAddress The deployed PerpMarket address.
     * @return vaultAddress The deployed LPVault address.
     */
    function createMarket(
        uint256 marketId,
        string memory name,
        string memory symbol,
        uint256 initialPrice
    ) external onlyOwner returns (address marketAddress, address vaultAddress) {
        if (markets[marketId].marketAddress != address(0)) revert MarketAlreadyExists();

        // 1. Deploy LPVault
        string memory vaultName = string.concat(name, " LP");
        string memory vaultSymbol = string.concat("pLP-", symbol);
        LPVault vault = new LPVault(collateralToken, vaultName, vaultSymbol);

        // 2. Deploy PerpMarket
        PerpMarket market = new PerpMarket(
            collateralToken,
            oracle,
            payable(address(vault)),
            marketId,
            name,
            symbol
        );

        marketAddress = address(market);
        vaultAddress = address(vault);

        markets[marketId] = MarketInfo({
            marketId: marketId,
            name: name,
            symbol: symbol,
            marketAddress: marketAddress,
            vaultAddress: vaultAddress,
            createdAt: block.timestamp
        });

        marketIds.push(marketId);

        // Link Vault to Market
        vault.setMarket(marketAddress);

        emit MarketCreated(marketId, name, symbol, marketAddress, vaultAddress, initialPrice);
    }

    /**
     * @notice Returns total number of registered markets.
     */
    function getMarketCount() external view returns (uint256) {
        return marketIds.length;
    }

    /**
     * @notice Returns single market details.
     */
    function getMarket(uint256 marketId) external view returns (MarketInfo memory) {
        MarketInfo memory info = markets[marketId];
        if (info.marketAddress == address(0)) revert MarketNotFound();
        return info;
    }

    /**
     * @notice Returns all markets in the registry.
     */
    function getAllMarkets() external view returns (MarketInfo[] memory) {
        uint256 count = marketIds.length;
        MarketInfo[] memory list = new MarketInfo[](count);
        for (uint256 i = 0; i < count; i++) {
            list[i] = markets[marketIds[i]];
        }
        return list;
    }
}
