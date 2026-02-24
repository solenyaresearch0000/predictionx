# Developer Integration Guide

## Building on FusionX

This guide covers integrating with FusionX contracts from external applications, bots, or services.

## Reading Market Data

### Get All Markets

```typescript
import { createPublicClient, http } from 'viem'
import { bscTestnet } from 'viem/chains'

const client = createPublicClient({
  chain: bscTestnet,
  transport: http('https://bsc-testnet-rpc.publicnode.com'),
})

const FACTORY = '0x10C46e779712a9A3e974CeDf0885F28800E2C45B'

// Get market count
const count = await client.readContract({
  address: FACTORY,
  abi: [{ type: 'function', name: 'getMarketsCount', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' }],
  functionName: 'getMarketsCount',
})

// Get paginated markets
const markets = await client.readContract({
  address: FACTORY,
  abi: [{ type: 'function', name: 'getMarketsPaginated', inputs: [{ name: 'offset', type: 'uint256' }, { name: 'limit', type: 'uint256' }], outputs: [{ type: 'address[]' }], stateMutability: 'view' }],
  functionName: 'getMarketsPaginated',
  args: [0n, 50n],
})
```

### Read Market Details

```typescript
const marketAbi = [
  { type: 'function', name: 'statement', inputs: [], outputs: [{ type: 'string' }], stateMutability: 'view' },
  { type: 'function', name: 'state', inputs: [], outputs: [{ type: 'uint8' }], stateMutability: 'view' },
  { type: 'function', name: 'odds', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
  { type: 'function', name: 'collateral', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
  { type: 'function', name: 'totalBets', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
  { type: 'function', name: 'remainingCapacity', inputs: [], outputs: [{ type: 'uint256' }], stateMutability: 'view' },
] as const

const statement = await client.readContract({
  address: marketAddress,
  abi: marketAbi,
  functionName: 'statement',
})
```

### Use Multicall for Efficiency

```typescript
const results = await client.multicall({
  contracts: [
    { address: marketAddress, abi: marketAbi, functionName: 'statement' },
    { address: marketAddress, abi: marketAbi, functionName: 'state' },
    { address: marketAddress, abi: marketAbi, functionName: 'odds' },
    { address: marketAddress, abi: marketAbi, functionName: 'collateral' },
    { address: marketAddress, abi: marketAbi, functionName: 'totalBets' },
  ],
})
```

## Writing Transactions

### Place a Bet

```typescript
import { createWalletClient } from 'viem'
import { parseEther } from 'viem'

// 1. Approve token spend
await walletClient.writeContract({
  address: tokenAddress,
  abi: erc20Abi,
  functionName: 'approve',
  args: [marketAddress, parseEther('10')],
})

// 2. Place bet
await walletClient.writeContract({
  address: marketAddress,
  abi: [{ type: 'function', name: 'placeBet', inputs: [{ name: 'amount', type: 'uint256' }], outputs: [], stateMutability: 'nonpayable' }],
  functionName: 'placeBet',
  args: [parseEther('10')],
})
```

### Create a Market

```typescript
const factoryAbi = [{
  type: 'function',
  name: 'createMarket',
  inputs: [
    { name: 'token', type: 'address' },
    { name: 'statement', type: 'string' },
    { name: 'collateral', type: 'uint256' },
    { name: 'odds', type: 'uint256' },
    { name: 'startTime', type: 'uint256' },
    { name: 'endTime', type: 'uint256' },
  ],
  outputs: [{ type: 'address' }],
  stateMutability: 'nonpayable',
}] as const

// Approve collateral first
await walletClient.writeContract({
  address: tokenAddress,
  abi: erc20Abi,
  functionName: 'approve',
  args: [FACTORY, parseEther('100')],
})

// Create market
const tx = await walletClient.writeContract({
  address: FACTORY,
  abi: factoryAbi,
  functionName: 'createMarket',
  args: [
    tokenAddress,
    'BTC will be above $100k on March 1st',
    parseEther('100'),      // 100 USDT collateral
    parseEther('2'),         // 2.0x odds
    0n,                      // startTime: 0 = immediate
    1709251200n,             // endTime: Unix timestamp
  ],
})
```

## Listening for Events

### Market Created Events

```typescript
const unwatch = client.watchContractEvent({
  address: FACTORY,
  abi: factoryAbi,
  eventName: 'MarketCreated',
  onLogs: (logs) => {
    for (const log of logs) {
      console.log('New market:', log.args.market)
      console.log('Statement:', log.args.statement)
      console.log('Odds:', Number(log.args.odds) / 1e18)
    }
  },
})
```

### Bet Placed Events

```typescript
client.watchContractEvent({
  address: marketAddress,
  abi: marketAbi,
  eventName: 'BetPlaced',
  onLogs: (logs) => {
    for (const log of logs) {
      console.log('Bettor:', log.args.bettor)
      console.log('Amount:', formatEther(log.args.amount))
    }
  },
})
```

## Development Setup

### Prerequisites

- Node.js 18+
- Foundry (forge, cast, anvil)
- Git

### Contracts

```bash
cd FusionX/contracts
forge install          # Install dependencies
forge build            # Compile
forge test             # Run tests
```

### Frontend

```bash
cd FusionX/frontend
npm install            # Install dependencies
cp .env.example .env   # Configure environment
npm run dev            # Start dev server (port 8002)
```

### Local Testing with Anvil

```bash
# Fork BSC Testnet locally
anvil --fork-url https://bsc-testnet-rpc.publicnode.com --chain-id 97

# Deploy to local fork
forge create src/ChallengerFactoryV2.sol:ChallengerFactoryV2 \
  --rpc-url http://localhost:8545 --private-key <ANVIL_KEY> --broadcast
```

## Math Reference

All amounts use 18-decimal fixed-point (WAD = 1e18):

```
1.0  = 1000000000000000000  (1e18)
0.05 = 50000000000000000    (5e16)  // 5%
2.5  = 2500000000000000000  (2.5e18)

// Multiplication
a * b / WAD  // e.g., 10e18 * 2e18 / 1e18 = 20e18

// Division
a * WAD / b  // e.g., 10e18 * 1e18 / 2e18 = 5e18
```
