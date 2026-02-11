# FusionX Wallet Integration Design

## Overview

This document outlines the integration of Sequence embedded wallets with social login and gas sponsorship for FusionX.

## Architecture Principles

### 1. Contract Compatibility

FusionX contracts are **already compatible** with smart wallets:
- Contracts interact with `msg.sender` regardless of wallet type (EOA or smart contract)
- ERC20 approval/transfer flows work identically
- No contract changes required

### 2. SDK Abstraction Layer

To protect against SDK changes and enable easy provider switching:

```
┌─────────────────────────────────────────────────────────────┐
│                     FusionX Frontend                         │
├─────────────────────────────────────────────────────────────┤
│                   Wallet Abstraction Layer                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Sequence   │  │   Particle   │  │   ZeroDev    │      │
│  │   Provider   │  │   Provider   │  │   Provider   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
├─────────────────────────────────────────────────────────────┤
│                      wagmi / viem                            │
├─────────────────────────────────────────────────────────────┤
│                   FusionX Contracts                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Factory    │  │    Market    │  │   Registry   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

### 3. Upgrade Resilience Matrix

| Change Type | Impact | Mitigation |
|-------------|--------|------------|
| Sequence SDK update | Frontend code | Abstraction layer isolates changes |
| Smart wallet impl change | None | Wallet address stays same |
| FusionX contract upgrade | Frontend config | ContractRegistry provides addresses |
| Chain ID change | Config only | Environment variables |
| Gas sponsorship changes | Dashboard only | No code changes |

## Contract Interaction Flow

### Current Flow (EOA)
```
User (EOA) → approve(Factory, amount) → USDT
User (EOA) → createMarket(...) → Factory → deploys Market
```

### Smart Wallet Flow (Identical from contract perspective)
```
User (Smart Wallet) → approve(Factory, amount) → USDT
User (Smart Wallet) → createMarket(...) → Factory → deploys Market
```

**Key insight**: Contracts don't care about wallet type. `msg.sender` is just an address.

## Sequence Integration Components

### 1. Configuration (`src/config/sequence.ts`)

```typescript
import { SequenceConnectConfig } from '@0xsequence/connect'

export const sequenceConfig: SequenceConnectConfig = {
  appName: 'FusionX',
  projectAccessKey: process.env.VITE_SEQUENCE_PROJECT_KEY!,
  waasConfigKey: process.env.VITE_SEQUENCE_WAAS_KEY!,

  // BNB Testnet
  chainIds: [97],
  defaultChainId: 97,

  // Social Login
  google: {
    clientId: process.env.VITE_GOOGLE_CLIENT_ID!
  },
  email: true,
  guest: true,

  // External wallets (optional)
  walletConnect: {
    projectId: process.env.VITE_WALLETCONNECT_PROJECT_ID
  },

  // Theme
  defaultTheme: 'dark'
}
```

### 2. Provider Setup (`src/providers/WalletProvider.tsx`)

```typescript
import { SequenceConnect } from '@0xsequence/connect'
import { sequenceConfig } from '../config/sequence'

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return (
    <SequenceConnect config={sequenceConfig}>
      {children}
    </SequenceConnect>
  )
}
```

### 3. Abstraction Layer (`src/lib/wallet/index.ts`)

```typescript
// Provider-agnostic wallet interface
export interface WalletProvider {
  connect(): Promise<void>
  disconnect(): Promise<void>
  getAddress(): Promise<string | null>
  isConnected(): boolean
  getWalletType(): 'eoa' | 'smart' | 'unknown'
}

// Current implementation uses Sequence
export { SequenceWalletProvider as WalletProvider } from './sequence'

// Future: Easy to swap
// export { ParticleWalletProvider as WalletProvider } from './particle'
```

## Gas Sponsorship Setup

### Sequence Builder Dashboard

1. **Create Project** → Get Project Access Key
2. **Enable WaaS** → Get WaaS Config Key
3. **Gas Tank Configuration**:
   - Add BNB testnet (Chain ID: 97)
   - Whitelist contract addresses:
     - ContractRegistry: `{REGISTRY_ADDRESS}`
     - ChallengerFactoryV2: `{FACTORY_ADDRESS}`
     - MockUSDT: `{TOKEN_ADDRESS}`
   - Note: Individual markets are created dynamically, may need wildcard or factory-based sponsorship

### Testnet Behavior

According to Sequence docs:
> "All testnet transactions are sponsored by default (except Porcini)"

However, **contract whitelisting is still required** to specify which contracts can be called with sponsorship.

## Environment Variables

```env
# Sequence
VITE_SEQUENCE_PROJECT_KEY=your_project_access_key
VITE_SEQUENCE_WAAS_KEY=your_waas_config_key

# Social Login
VITE_GOOGLE_CLIENT_ID=your_google_client_id

# Optional: External Wallets
VITE_WALLETCONNECT_PROJECT_ID=your_wc_project_id
```

## Migration Strategy

### Phase 1: Add Sequence Support (Non-Breaking)
- Install Sequence packages
- Add SequenceConnect alongside existing wagmi
- Support both EOA and smart wallets
- Test with existing contracts

### Phase 2: Enable Gas Sponsorship
- Configure Sequence Builder dashboard
- Whitelist FusionX contracts
- Test gasless flows on BNB testnet

### Phase 3: Remove Legacy (Optional)
- Once stable, can simplify to Sequence-only
- Or keep both for maximum compatibility

## SDK Versioning Considerations

### Sequence Package Versions
```json
{
  "@0xsequence/connect": "^3.x",
  "@0xsequence/hooks": "^3.x",
  "wagmi": "^2.x",
  "viem": "^2.x"
}
```

### Breaking Change Protection

1. **Pin major versions** in package.json
2. **Test SDK updates** in development before production
3. **Abstraction layer** isolates SDK-specific code
4. **Feature flags** can disable new SDK features if issues arise

## Dynamic Market Sponsorship

Challenge: Markets are deployed dynamically by the factory.

### Solution Options

1. **Sponsor Factory Only**: Users pay gas for market interactions
   - Simplest, but not fully gasless

2. **Factory-Based Sponsorship**: Sequence may support sponsoring any contract deployed by a whitelisted factory
   - Check Sequence docs/support for this feature

3. **Batch Whitelisting**: Script to add new markets to whitelist
   - More maintenance, but works

4. **Wildcard/Pattern Matching**: If Sequence supports contract pattern matching
   - Most elegant if available

### Recommended Approach

Start with Option 1 (Factory + Registry sponsored), then explore Option 2 with Sequence support.

## Current Implementation Status

### Completed (Code Side)
- [x] Sequence SDK installed (`@0xsequence/connect@^5.4.8`)
- [x] SequenceConnect provider wrapping App
- [x] WalletConnect component using Sequence hooks
- [x] Connect modal opens correctly on desktop and mobile
- [x] External wallet options visible (MetaMask, Coinbase)
- [x] Environment variables configured

### Pending (Dashboard Configuration)

To enable email/Google social login, configure in **Sequence Builder** (https://sequence.build):

1. **Project Settings → Authentication**
   - Enable "Email" sign-in method
   - For Google: Add Google OAuth Client ID
   - For Apple: Add Apple Sign-In credentials (optional)

2. **Gas Sponsorship → Contracts**
   - Add BNB Testnet (Chain ID: 97)
   - Whitelist contract addresses once deployed:
     - ContractRegistry
     - ChallengerFactoryV2
     - MockUSDT
   - Note: Market contracts deployed by factory may need separate handling

3. **Gas Tank → Funding**
   - For mainnet: Add funds to gas tank
   - For testnet: Should be auto-sponsored (verify)

### Console Warnings (Non-Critical)

The following React warnings appear but don't affect functionality:
- `Invalid DOM property fill-rule/clip-rule/clip-path` - SVG attribute casing (Sequence UI)
- `DialogContent requires DialogTitle` - Accessibility warning from Sequence modal

## Testing Checklist

- [x] Connect modal opens
- [x] External wallet options visible
- [ ] Social login (Google) works - requires dashboard config
- [ ] Email login works - requires dashboard config
- [ ] Smart wallet created successfully
- [ ] Token approval works
- [ ] Market creation (gasless) works
- [ ] Placing bets (gasless) works
- [ ] Claiming winnings (gasless) works
- [ ] Wallet disconnect/reconnect preserves state
- [ ] Multiple sessions (different devices) work

## Rollback Plan

If Sequence integration fails:
1. Revert to previous wagmi-only setup
2. Keep abstraction layer for future attempts
3. Try alternative: Particle Network (100% free)
