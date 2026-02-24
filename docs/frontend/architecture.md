# Frontend Architecture

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 + Vite |
| Chain Interaction | wagmi v3 + viem v2 |
| Wallet | Sequence WaaS (embedded) + external wallets via wagmi connectors |
| Styling | Tailwind CSS with CSS custom properties |
| State | React hooks + TanStack Query (via wagmi) |

## Project Structure

```
frontend/src/
├── main.tsx                    # App entry point
├── App.tsx                     # Router + providers
├── config/
│   ├── contracts.ts            # Contract addresses, constants, enums
│   ├── wagmi.ts                # wagmi + chain configuration
│   └── sequence.ts             # Sequence WaaS configuration
├── abis/
│   └── index.ts                # ABI exports (challengerMarketV2Abi, etc.)
├── hooks/
│   ├── index.ts                # Hook barrel exports
│   ├── useMarket.ts            # Read single market data + user position
│   ├── useMarkets.ts           # Read all markets (paginated)
│   ├── usePlaceBet.ts          # Write: place a challenger bet
│   ├── useClaim.ts             # Write: claim, refund, withdraw fees
│   ├── useCreateMarket.ts      # Write: create a new market
│   ├── useAdminActions.ts      # Write: resolve, approve, reject, cancel
│   ├── useContractRegistry.ts  # Read: factory + token addresses from registry
│   └── useDispute.ts           # Write: dispute (deactivated)
├── pages/
│   ├── HomePage.tsx             # Market listing with filters
│   ├── MarketPage.tsx           # Individual market view
│   ├── CreateMarketPage.tsx     # Market creation form
│   ├── MyBetsPage.tsx           # User's bet history
│   └── MyMarketsPage.tsx        # User's created markets
└── components/
    ├── Header.tsx               # Navigation bar
    ├── WalletConnect.tsx         # Wallet connection UI
    ├── MarketCard.tsx            # Market card in listing
    ├── BettingPanel.tsx          # Bet placement form
    ├── PoolStats.tsx             # Market statistics sidebar
    ├── ContractStatus.tsx        # Contract connection indicator
    └── Faucet.tsx                # Testnet token faucet
```

## Data Flow

### Reading Market Data

```
useMarket(address)
  → useReadContracts([creator, token, statement, collateral, odds, state, ...])
  → wagmi batches into single RPC multicall
  → Returns MarketData object with all fields

  Handles V1/V2 compatibility:
  - Tries V2 fields first (totalBets, remainingCapacity, getBet)
  - Falls back to V1 fields (totalNoBets, remainingNoCapacity, noBets)
```

### Writing Transactions

```
usePlaceBet(marketAddress)
  → useWriteContract() from wagmi
  → User approves token spend (if needed)
  → Calls market.placeBet(amount)
  → useWaitForTransactionReceipt() for confirmation
```

### Contract Discovery

```
useContractRegistry(registryAddress)
  → Reads "ChallengerFactoryV2" → factory address
  → Reads "MockUSDT" → token address
  → Provides addresses to all other hooks

  Fallback: If registry unavailable, uses env vars:
  - VITE_FACTORY_ADDRESS
  - VITE_USDT_ADDRESS
```

## Styling System

The app uses CSS custom properties for theming:

```css
--fusionx-bg: #0f1117          /* Page background */
--fusionx-bg-card: #1a1d28     /* Card backgrounds */
--fusionx-bg-input: #252836    /* Input backgrounds */
--fusionx-border: #2d3148      /* Border color */
--fusionx-text: #e4e4e7        /* Primary text */
--fusionx-text-secondary: #9ca3af  /* Secondary text */
--fusionx-primary: #f5c542     /* Yellow accent */
--fusionx-success: #22c55e     /* Green */
--fusionx-danger: #ef4444      /* Red */
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_CONTRACT_REGISTRY` | ContractRegistry address |
| `VITE_FACTORY_ADDRESS` | Factory address (fallback) |
| `VITE_USDT_ADDRESS` | Token address (fallback) |
| `VITE_SEQUENCE_PROJECT_ACCESS_KEY` | Sequence WaaS key |
| `VITE_SEQUENCE_WAAS_CONFIG_KEY` | Sequence WaaS config |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |
