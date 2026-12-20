// SPDX-License-Identifier: MIT
import { createWalletClient, createPublicClient, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { localhost } from 'viem/chains';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load deployment config
const configPath = path.join(__dirname, 'config.json');
if (!fs.existsSync(configPath)) {
  console.error(`Config file not found at ${configPath}. Run deployment script first.`);
  process.exit(1);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// Anvil default private key (Account 0)
const PRIVATE_KEY = process.env.ORACLE_PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const RPC_URL = process.env.RPC_URL || 'http://127.0.0.1:8545';
const INTERVAL_MS = parseInt(process.env.UPDATE_INTERVAL_MS || '5000', 10);

const anvilChain = {
  ...localhost,
  id: 31337,
  name: 'Anvil Localhost'
};

const account = privateKeyToAccount(PRIVATE_KEY);

const publicClient = createPublicClient({
  chain: anvilChain,
  transport: http(RPC_URL)
});

const walletClient = createWalletClient({
  account,
  chain: anvilChain,
  transport: http(RPC_URL)
});

const oracleAbi = parseAbi([
  'function setPrice(uint256 marketId, uint256 newPrice) external',
  'function setPricesBatch(uint256[] calldata marketIds, uint256[] calldata newPrices) external',
  'function getPrice(uint256 marketId) external view returns (uint256 price, uint256 updatedAt)'
]);

console.log('====================================================');
console.log('🚀 Perpify Mock Oracle Service Started');
console.log(`📡 RPC URL: ${RPC_URL}`);
console.log(`🔑 Updater Address: ${account.address}`);
console.log(`🏦 MockOracle Contract: ${config.oracle}`);
console.log(`⏱️  Update Frequency: Every ${INTERVAL_MS / 1000}s`);
console.log('====================================================\n');

// In-memory price state in 8-decimal BigInt units
const currentPrices = new Map();

// Initialize prices
for (const m of config.markets) {
  // initialPrice * 1e8
  const initialBig = BigInt(Math.round(m.initialPrice * 1e8));
  currentPrices.set(m.id, initialBig);
}

async function updatePrices() {
  try {
    const marketIds = [];
    const newPrices = [];
    const logSegments = [];

    for (const m of config.markets) {
      const prevPrice = currentPrices.get(m.id);
      
      // Random walk between -0.30% and +0.30%
      // Slight upward bias (0.495) for organic growth
      const pctChange = (Math.random() - 0.495) * 0.006;
      const multiplier = 1 + pctChange;

      let nextPriceNum = Math.round(Number(prevPrice) * multiplier);
      if (nextPriceNum <= 0) nextPriceNum = 1;
      const nextPriceBig = BigInt(nextPriceNum);

      currentPrices.set(m.id, nextPriceBig);
      marketIds.push(BigInt(m.id));
      newPrices.push(nextPriceBig);

      const displayPrice = (Number(nextPriceBig) / 1e8).toFixed(m.id === 2 ? 3 : 2);
      const sign = pctChange >= 0 ? '+' : '';
      const displayPct = `${sign}${(pctChange * 100).toFixed(2)}%`;
      logSegments.push(`${m.symbol}: ${displayPrice} (${displayPct})`);
    }

    // Call setPricesBatch on MockOracle contract
    const hash = await walletClient.writeContract({
      address: config.oracle,
      abi: oracleAbi,
      functionName: 'setPricesBatch',
      args: [marketIds, newPrices]
    });

    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] 📈 Nudge: ${logSegments.join(' | ')} [tx: ${hash.slice(0, 10)}...]`);
  } catch (err) {
    if (err.message && err.message.includes('fetch failed')) {
      console.log(`[${new Date().toLocaleTimeString()}] ⚠️ Waiting for Anvil RPC at ${RPC_URL}...`);
    } else {
      console.error(`[${new Date().toLocaleTimeString()}] ❌ Error updating oracle prices:`, err.message || err);
    }
  }
}

// Initial fetch from contract (if already seeded)
async function syncFromContract() {
  try {
    for (const m of config.markets) {
      try {
        const [price] = await publicClient.readContract({
          address: config.oracle,
          abi: oracleAbi,
          functionName: 'getPrice',
          args: [BigInt(m.id)]
        });
        if (price > 0n) {
          currentPrices.set(m.id, price);
        }
      } catch {}
    }
  } catch {}
}

async function start() {
  await syncFromContract();
  // Run first update immediately
  await updatePrices();
  // Loop every 5s
  setInterval(updatePrices, INTERVAL_MS);
}

start();
