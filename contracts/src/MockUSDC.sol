// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title MockUSDC
 * @notice Standard 6-decimal ERC20 token simulating USDC for testnet/local perpetual trading.
 * @dev Includes a public, unrestricted mint function to allow faucet-style testing.
 */
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USD Coin", "USDC") {
        // Mint initial supply of 10,000,000 USDC to deployer
        _mint(msg.sender, 10_000_000 * 1e6);
    }

    /**
     * @notice Returns 6 decimals to match production USDC.
     */
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /**
     * @notice Allows any user or script to mint mock test USDC.
     * @param to Address receiving the newly minted tokens.
     * @param amount Amount of tokens to mint (in 6-decimal units, e.g., 1000 * 1e6 for $1,000).
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
