// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title LPVault
 * @notice ERC4626-style liquidity provider vault backing an RWA Perpetual Futures Market.
 * @dev Liquidity providers deposit USDC collateral to serve as the counterparty pool for traders.
 * In return, LPs earn:
 *  1. A configurable majority share of all trading fees (e.g. 70% of open/close fees).
 *  2. Trader losses upon close or liquidation.
 * Conversely, if traders win, payouts are settled from this vault.
 * Share price increases monotonically from accumulated trading fees:
 *  sharePrice = (totalAssets() * 1e18) / totalSupply()
 */
contract LPVault is ERC20, Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Underlying collateral asset (MockUSDC, 6 decimals)
    IERC20 public immutable asset;

    /// @notice The PerpMarket linked to this vault
    address public market;

    /// @notice Total trading fees accrued to this vault since inception (in USDC 6 decimals)
    uint256 public cumulativeTradingFees;

    /// @notice Emitted when market address is set
    event MarketSet(address indexed market);

    /// @notice Emitted on LP deposit
    event Deposit(address indexed caller, address indexed owner, uint256 assets, uint256 shares);

    /// @notice Emitted on LP withdrawal
    event Withdraw(address indexed caller, address indexed receiver, address indexed owner, uint256 assets, uint256 shares);

    /// @notice Emitted when trading fees are paid into the vault
    event FeeAccrued(uint256 feeAmount, uint256 newTotalFees);

    /// @notice Emitted when trader payout is settled from the vault
    event PayoutSettled(address indexed recipient, uint256 amount);

    error OnlyMarket();
    error ZeroAmount();
    error InsufficientLiquidity();
    error MarketAlreadySet();

    modifier onlyMarket() {
        if (msg.sender != market) revert OnlyMarket();
        _;
    }

    /**
     * @param _asset Underlying token address (MockUSDC)
     * @param _name Name for the LP share token (e.g. "Perpify Stripe LP")
     * @param _symbol Symbol for the LP share token (e.g. "pLP-STRIPE")
     */
    constructor(
        address _asset,
        string memory _name,
        string memory _symbol
    ) ERC20(_name, _symbol) Ownable(msg.sender) {
        asset = IERC20(_asset);
    }

    /**
     * @notice Links the authorized PerpMarket contract. Can only be configured once.
     * @param _market PerpMarket address.
     */
    function setMarket(address _market) external onlyOwner {
        if (_market == address(0)) revert ZeroAmount();
        if (market != address(0)) revert MarketAlreadySet();
        market = _market;
        emit MarketSet(_market);
    }

    /**
     * @notice Total underlying USDC assets managed by the vault.
     */
    function totalAssets() public view returns (uint256) {
        return asset.balanceOf(address(this));
    }

    /**
     * @notice Current share price formatted with 18 decimals ($1.00 = 1e18).
     */
    function getSharePrice() public view returns (uint256) {
        uint256 supply = totalSupply();
        if (supply == 0) {
            return 1e18; // Default initial price $1.00
        }
        // assets (6 decimals) * 1e30 / supply (18 decimals) = 1e18 share price
        return (totalAssets() * 1e30) / supply;
    }

    /**
     * @notice Deposit USDC to mint LP vault shares.
     * @param assets Amount of USDC to deposit (6 decimals).
     * @param receiver Address receiving the LP shares.
     * @return shares Amount of LP shares minted (18 decimals).
     */
    function deposit(uint256 assets, address receiver) external nonReentrant returns (uint256 shares) {
        if (assets == 0) revert ZeroAmount();

        uint256 supply = totalSupply();
        uint256 currentAssets = totalAssets();

        if (supply == 0 || currentAssets == 0) {
            // Initial 1:1 exchange rate: 1 USDC (1e6) = 1 LP share (1e18)
            shares = assets * 1e12;
        } else {
            // shares = (assets * supply) / currentAssets
            shares = (assets * supply) / currentAssets;
        }

        if (shares == 0) revert ZeroAmount();

        asset.safeTransferFrom(msg.sender, address(this), assets);
        _mint(receiver, shares);

        emit Deposit(msg.sender, receiver, assets, shares);
    }

    /**
     * @notice Burn LP shares to redeem underlying USDC.
     * @param shares Amount of LP shares to burn (18 decimals).
     * @param receiver Address receiving redeemed USDC.
     * @return assets Amount of USDC returned (6 decimals).
     */
    function withdraw(uint256 shares, address receiver) external nonReentrant returns (uint256 assets) {
        if (shares == 0) revert ZeroAmount();
        uint256 supply = totalSupply();
        if (shares > balanceOf(msg.sender)) revert InsufficientLiquidity();

        uint256 currentAssets = totalAssets();
        // assets = (shares * currentAssets) / supply
        assets = (shares * currentAssets) / supply;
        if (assets == 0) revert ZeroAmount();
        if (assets > currentAssets) revert InsufficientLiquidity();

        _burn(msg.sender, shares);
        asset.safeTransfer(receiver, assets);

        emit Withdraw(msg.sender, receiver, msg.sender, assets, shares);
    }

    /**
     * @notice Called by PerpMarket when a trading fee is allocated to LPs.
     * @dev Increases totalAssets(), which directly raises getSharePrice() for all LPs.
     * @param feeAmount USDC fee transferred into this vault (6 decimals).
     */
    function accrueTradingFee(uint256 feeAmount) external onlyMarket {
        if (feeAmount == 0) return;
        cumulativeTradingFees += feeAmount;
        emit FeeAccrued(feeAmount, cumulativeTradingFees);
    }

    /**
     * @notice Called by PerpMarket to pay out net profits to a winning trader upon close.
     * @param recipient Trader receiving the payout.
     * @param amount Payout in USDC (6 decimals).
     */
    function settlePayout(address recipient, uint256 amount) external nonReentrant onlyMarket {
        if (amount == 0) return;
        if (amount > totalAssets()) revert InsufficientLiquidity();
        asset.safeTransfer(recipient, amount);
        emit PayoutSettled(recipient, amount);
    }

    /**
     * @notice Called by PerpMarket when a trader closes with net loss or gets liquidated.
     * @dev The losing collateral is retained in or transferred into the vault to back LP value.
     */
    function receiveProfit(uint256 amount) external onlyMarket {
        // Funds are transferred in from PerpMarket; no additional state update needed
        // as totalAssets() naturally reflects the higher balance.
    }
}
