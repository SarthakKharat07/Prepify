// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockOracle
 * @notice Stores and serves reference mark prices for real-world asset (RWA) perpetual futures markets.
 * @dev Prices are stored with 8 decimals (e.g., $70.00 = 70_00000000), matching standard Chainlink / Pyth feeds.
 * Only the contract owner or an authorized updater (the background oracle bot) can set prices.
 */
contract MockOracle is Ownable {
    /// @notice Authorized signer or bot address allowed to update prices
    address public authorizedUpdater;

    /// @notice Maps market ID to current reference price (8 decimals)
    mapping(uint256 => uint256) public prices;

    /// @notice Maps market ID to timestamp of last price update
    mapping(uint256 => uint256) public lastUpdatedAt;

    /// @notice Emitted when a market's price is updated
    event PriceUpdated(uint256 indexed marketId, uint256 newPrice, uint256 timestamp);

    /// @notice Emitted when the authorized updater address is modified
    event AuthorizedUpdaterChanged(address indexed oldUpdater, address indexed newUpdater);

    error Unauthorized();
    error InvalidPrice();

    modifier onlyUpdaterOrOwner() {
        if (msg.sender != authorizedUpdater && msg.sender != owner()) {
            revert Unauthorized();
        }
        _;
    }

    constructor(address _authorizedUpdater) Ownable(msg.sender) {
        if (_authorizedUpdater == address(0)) revert Unauthorized();
        authorizedUpdater = _authorizedUpdater;
        emit AuthorizedUpdaterChanged(address(0), _authorizedUpdater);
    }

    /**
     * @notice Updates the address authorized to feed oracle prices.
     * @param _newUpdater New authorized bot address.
     */
    function setAuthorizedUpdater(address _newUpdater) external onlyOwner {
        if (_newUpdater == address(0)) revert Unauthorized();
        address old = authorizedUpdater;
        authorizedUpdater = _newUpdater;
        emit AuthorizedUpdaterChanged(old, _newUpdater);
    }

    /**
     * @notice Sets the price for a specific market.
     * @param marketId Unique identifier for the RWA market.
     * @param newPrice New price formatted to 8 decimals (e.g. 70e8 for $70.00).
     */
    function setPrice(uint256 marketId, uint256 newPrice) external onlyUpdaterOrOwner {
        if (newPrice == 0) revert InvalidPrice();
        prices[marketId] = newPrice;
        lastUpdatedAt[marketId] = block.timestamp;
        emit PriceUpdated(marketId, newPrice, block.timestamp);
    }

    /**
     * @notice Convenience batch price updater for gas savings in bot loops.
     * @param marketIds Array of market identifiers.
     * @param newPrices Array of new prices (8 decimals).
     */
    function setPricesBatch(uint256[] calldata marketIds, uint256[] calldata newPrices) external onlyUpdaterOrOwner {
        require(marketIds.length == newPrices.length, "Mismatched arrays");
        for (uint256 i = 0; i < marketIds.length; i++) {
            if (newPrices[i] == 0) revert InvalidPrice();
            prices[marketIds[i]] = newPrices[i];
            lastUpdatedAt[marketIds[i]] = block.timestamp;
            emit PriceUpdated(marketIds[i], newPrices[i], block.timestamp);
        }
    }

    /**
     * @notice Reads the current price and timestamp for a market.
     * @param marketId Market identifier.
     * @return price Price with 8 decimals.
     * @return updatedAt Timestamp of latest update.
     */
    function getPrice(uint256 marketId) external view returns (uint256 price, uint256 updatedAt) {
        price = prices[marketId];
        updatedAt = lastUpdatedAt[marketId];
        if (price == 0) revert InvalidPrice();
    }
}
