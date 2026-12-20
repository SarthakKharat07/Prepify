# Perpify — RWA Perpetual Futures DEX (MVP)

An on-chain perpetual futures exchange for **Real-World Assets (RWAs)** including private company valuations, macroeconomic data prints, and regional housing indices.

> **DEMO — mock oracle, test funds only.** Built for local development on Foundry Anvil (`chainId: 31337`).

---

## Architecture & Repository Structure

```text
Perpify/
├── contracts/                  # Foundry Solidity project (^0.8.24 + OpenZeppelin)
│   ├── src/
│   │   ├── MockUSDC.sol        # 6-decimal ERC20 with public mint() faucet
│   │   ├── MockOracle.sol      # 8-decimal price feed with authorized updater
│   │   ├── LPVault.sol         # Per-market ERC4626-style counterparty USDC vault
│   │   ├── PerpMarket.sol      # Leveraged perp trading, vAMM slippage, funding, liquidation
│   │   └── PerpFactory.sol     # Market + vault deployer and registry
│   ├── test/                   # Foundry unit tests
│   ├── script/Deploy.s.sol     # Anvil deployment & seeding script
│   ├── deployments.json        # Generated contract addresses
│   └── foundry.toml
├── oracle-service/             # Node.js mock oracle updater (5s random walk)
│   ├── index.js
│   ├── config.json             # Generated contract addresses & market metadata
│   └── package.json
├── frontend/                   # Next.js 14 (App Router) + TypeScript + Tailwind + wagmi/viem
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx                # Market list & open positions overview
│   │   │   ├── trade/[marketId]/page.tsx # Trading terminal (chart, order form, positions)
│   │   │   └── vault/page.tsx          # Per-market LP Vault deposit/withdraw
│   │   ├── components/         # Navbar, MarketsTable, PriceChart, OrderForm, PositionsTable, VaultCard
│   │   └── config/             # wagmi config, ABIs, generated contracts.json
│   └── package.json
└── README.md
```

---

## Seeded Markets (MVP)

| Market ID | Name | Symbol | Initial Price (8 decimals) | Initial LP Vault Liquidity |
|---:|---|---|---:|---:|
| `1` | Stripe Valuation | `STRIPE-PERP` | `$70.00` ($70B index) | `500,000 USDC` |
| `2` | US CPI YoY | `CPI-PERP` | `3.20%` | `500,000 USDC` |
| `3` | Austin Housing Index | `ATX-HOUSING-PERP` | `245.00 pts` | `500,000 USDC` |

---

## Prerequisites

- **Foundry** (`forge`, `anvil`, `cast`) — <https://book.getfoundry.sh/getting-started/installation>
- **Node.js** `>= 18` and **npm**
- Browser wallet extension (e.g., MetaMask) configured for Anvil Localhost (`http://127.0.0.1:8545`, Chain ID `31337`)

---

## Run Order (Anvil → Deploy → Oracle → Frontend)

### 1. Start Anvil (Terminal 1)

```powershell
anvil --port 8545 --chain-id 31337
```

Keep Anvil running. By default it funds Account 0 (`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`), which `Deploy.s.sol` and `oracle-service/index.js` use as the deployer and authorized oracle updater.

### 2. Build, Test, and Deploy Contracts (Terminal 2)

```powershell
cd contracts

# Run Foundry test suite
forge test -vv

# Deploy MockUSDC, MockOracle, PerpFactory, 3 markets + LP vaults
forge script script/Deploy.s.sol:DeployScript --rpc-url http://127.0.0.1:8545 --broadcast --non-interactive
```

`DeployScript` automatically:
- Seeds oracle prices (`70.00`, `3.20`, `245.00`).
- Creates the 3 markets and deposits `500,000 USDC` into each `LPVault`.
- Mints test `MockUSDC` to Anvil accounts 0, 1, and 2.
- Writes deployed addresses to `contracts/deployments.json`, `frontend/src/config/contracts.json`, and `oracle-service/config.json`.

*(If you want to specify a custom private key, set `$env:PRIVATE_KEY = "0x..."` before running `forge script`.)*

### 3. Start the Mock Oracle Service (Terminal 2)

```powershell
cd oracle-service
npm install
npm start
```

Every 5 seconds (`UPDATE_INTERVAL_MS=5000`), the service applies a small random walk (~±0.30%) to each market and calls `MockOracle.setPricesBatch()`.

Optional environment variables:
- `RPC_URL` (default: `http://127.0.0.1:8545`)
- `ORACLE_PRIVATE_KEY` (default: Anvil Account 0 key)
- `UPDATE_INTERVAL_MS` (default: `5000`)

### 4. Start the Frontend (Terminal 3)

```powershell
cd frontend
npm install
npm run dev
```

For production build/start:

```powershell
npm run build
npm run start
```

Open **`http://localhost:3001`** in your browser.

---

## Economics & Math Summary

- **vAMM Execution & Slippage (`PerpMarket.getExecutionPrice`)**:
  - `slippageBps = min(500, (notionalSize * 10_000) / (2 * VIRTUAL_LIQUIDITY_DEPTH))` where `VIRTUAL_LIQUIDITY_DEPTH = 5,000,000 USDC`.
  - Longs pay `oraclePrice * (1 + slippageBps / 10_000)`; Shorts receive `oraclePrice * (1 - slippageBps / 10_000)`.
- **Fees & LP Split**:
  - `TRADING_FEE_BPS = 10` (`0.10%` on notional at open and close).
  - `LP_FEE_SHARE_BPS = 7000` (`70%` of fees go directly to the market's `LPVault`).
- **Funding Rate (`PerpMarket.getCurrentFundingRatePerHourBps`)**:
  - Continuous per-second accrual via `cumulativeFundingIndex`.
  - `hourlyRateBps = ((totalLongOI - totalShortOI) * 10) / totalOI` (capped at `±0.1%/hr`). Positive means Longs pay Shorts; negative means Shorts pay Longs.
- **Liquidation (`PerpMarket.liquidate`)**:
  - `MAINTENANCE_MARGIN_BPS = 500` (`5.0%`), `MIN_COLLATERAL = 10 USDC`, leverage `1x–10x`.
  - Long liquidation price: `P_entry * (1 - (1 - 0.05) / leverage)`
  - Short liquidation price: `P_entry * (1 + (1 - 0.05) / leverage)`
  - Anyone can call `liquidate(positionId)` when `equity <= notionalSize * 5%` to claim a `2.5%` keeper bounty (`LIQUIDATION_REWARD_BPS = 250`, min 1 USDC when equity allows); remaining collateral goes to `LPVault`.

---

## Known Limitations & Assumptions (MVP)

- **Mock Oracle Only:** Prices are simulated via random walk from a single authorized signer; not suitable for production without decentralized oracle feeds (Chainlink/Pyth) and staleness circuit breakers.
- **Single Collateral & Isolated Margin:** Only 6-decimal `MockUSDC` is accepted; cross-margin and portfolio margin are out of scope.
- **Simplified Funding & vAMM:** Funding depends solely on open-interest skew and vAMM uses linear depth around oracle mark price rather than an order book or dynamic virtual reserves.
- **Local Dev Defaults:** Default Anvil private keys are embedded for zero-config local testing; never use these keys on public networks.
