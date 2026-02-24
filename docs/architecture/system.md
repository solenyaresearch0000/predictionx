# System Architecture

## Overview

FusionX uses a factory pattern with upgradeable proxies. The system consists of three layers:

```
┌─────────────────────────────────────────────────────┐
│                    Frontend (React)                  │
│  wagmi hooks → Sequence WaaS wallet → BSC Testnet   │
└──────────────────────┬──────────────────────────────┘
                       │ RPC calls
┌──────────────────────▼──────────────────────────────┐
│              Smart Contract Layer (BSC)              │
│                                                      │
│  ┌──────────────────┐    ┌───────────────────────┐  │
│  │ ContractRegistry │    │  ChallengerFactoryV2  │  │
│  │   (name→addr)    │    │     (UUPS Proxy)      │  │
│  └──────────────────┘    └───────────┬───────────┘  │
│                                      │ creates       │
│                          ┌───────────▼───────────┐  │
│                          │  UpgradeableBeacon     │  │
│                          └───────────┬───────────┘  │
│                                      │ points to     │
│                  ┌───────────────────▼────────────┐  │
│                  │  ChallengerMarketV2 (impl)     │  │
│                  └───────────────────────────────┘  │
│                        ▲ ▲ ▲                        │
│                  ┌─────┘ │ └──────┐                 │
│              BeaconProxy  BeaconProxy  BeaconProxy   │
│              (Market 1)   (Market 2)   (Market N)    │
└─────────────────────────────────────────────────────┘
```

## Contract Relationships

### ChallengerFactoryV2 (Singleton)
- Creates new market instances as `BeaconProxy` contracts
- Manages global configuration (fee rates, whitelisted tokens, resolvers)
- Owns the `UpgradeableBeacon` — can upgrade all markets at once
- Uses UUPS proxy pattern for its own upgrades

### UpgradeableBeacon
- Stores the address of the current `ChallengerMarketV2` implementation
- All `BeaconProxy` markets delegate calls through this beacon
- Upgrading the beacon upgrades ALL markets simultaneously

### ChallengerMarketV2 (Implementation)
- Logic contract — never called directly
- Each market is a `BeaconProxy` that delegates to this implementation
- Holds per-market state: bets, collateral, fees, outcome

### ContractRegistry
- On-chain name→address registry
- Frontend reads factory and token addresses from here
- Decouples frontend from hardcoded addresses; redeployments only require a registry update

## Data Flow

### Market Creation
```
User → Factory.createMarket(token, statement, collateral, odds, startTime, endTime)
  1. Validates: token whitelisted, odds in range, timestamps valid
  2. Deploys new BeaconProxy with initialization data
  3. Transfers collateral from user to the new market proxy
  4. Emits MarketCreated event
```

### Placing a Bet
```
Challenger → Market.placeBet(amount)
  1. Validates: market is Open, within time window, capacity available
  2. Records bet in storage
  3. Transfers tokens from challenger to market
```

### Resolution Flow
```
Resolver → Factory.resolveMarket(market, outcome)
  → Market.resolve(outcome)          // State: Open → PendingApproval

Admin → Factory.approvePayout(market)
  → Market.approvePayout()            // State: PendingApproval → Approved

Winner → Market.claim()               // Transfers winnings
Admin → Market.withdrawPlatformFees() // Transfers accumulated fees
Creator → Market.withdrawCreatorFees() // Transfers creator fees
```

### Rejection/Refund Flow
```
Admin → Factory.rejectPayout(market, reason)
  → Market.rejectPayout(reason)       // State: PendingApproval → Rejected

All users → Market.refund()            // Full refund of bets + collateral
```

## Wallet Integration

The frontend uses **Sequence WaaS** (Wallet-as-a-Service) for embedded wallet functionality:
- Users sign in via social login (Google) — no browser extension needed
- Transactions are relayed through Sequence's infrastructure
- Gas sponsorship via Sequence Builder gas tank

Alternatively, users can connect external wallets (Rabby, MetaMask) through standard wagmi connectors.
