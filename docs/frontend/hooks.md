# Hooks Reference

All hooks are exported from `src/hooks/index.ts` and can be imported as:
```typescript
import { useMarket, usePlaceBet, useIsAdmin } from '../hooks'
```

## Read Hooks

### `useMarket(address)`
> Source: `hooks/useMarket.ts`

Reads all data for a single market in one multicall.

```typescript
const { market, isLoading, error, refetch } = useMarket(marketAddress)
```

**Returns**: `MarketData` object with all fields:
- `creator`, `token`, `statement`, `collateral`, `odds`
- `state`, `outcome`, `totalBets`, `remainingCapacity`, `totalPool`
- `platformFeeRate`, `feeRecipient`, `resolvedAt`
- `startTime`, `endTime`
- `accumulatedPlatformFees`, `accumulatedCreatorFees`

**V1 Compatibility**: Automatically falls back to V1 ABI for `totalNoBets`, `remainingNoCapacity`, `noBets` on pre-upgrade markets.

### `useUserPosition(marketAddress)`
> Source: `hooks/useMarket.ts`

Reads the connected user's position in a market.

```typescript
const { position, refetch } = useUserPosition(marketAddress)
// position: { bet: bigint, claimable: bigint, hasClaimed: boolean }
```

### `useMarkets(factoryAddress)`
> Source: `hooks/useMarkets.ts`

Reads all markets from the factory for the market listing page.

### `useIsAdmin(factoryAddress)`
> Source: `hooks/useAdminActions.ts`

Checks if the connected wallet is an authorized resolver.

```typescript
const { isAdmin } = useIsAdmin(factoryAddress)
```

### `useFactoryAddress()`
> Source: `hooks/useContractRegistry.ts`

Returns the factory address from the ContractRegistry.

```typescript
const { address: factoryAddress } = useFactoryAddress()
```

## Write Hooks

### `usePlaceBet(marketAddress)`
> Source: `hooks/usePlaceBet.ts`

Places a challenger bet. Handles token approval and bet transaction.

```typescript
const { placeBet, isPlacing, isConfirmed, error } = usePlaceBet(marketAddress)
// placeBet(amount: bigint)
```

### `useClaim(marketAddress)`
> Source: `hooks/useClaim.ts`

Claims winnings after market approval.

```typescript
const { claim, isClaiming, isConfirmed } = useClaim(marketAddress)
```

### `useRefund(marketAddress)`
> Source: `hooks/useClaim.ts`

Claims refund after cancellation or rejection.

```typescript
const { refund, isRefunding, isConfirmed } = useRefund(marketAddress)
```

### `useWithdrawPlatformFees(marketAddress)`
> Source: `hooks/useClaim.ts`

Withdraws accumulated platform fees.

```typescript
const { withdrawPlatformFees, isWithdrawing, isConfirmed, withdrawError } =
  useWithdrawPlatformFees(marketAddress)
```

### `useWithdrawCreatorFees(marketAddress)`
> Source: `hooks/useClaim.ts`

Withdraws accumulated creator fees.

```typescript
const { withdrawCreatorFees, isWithdrawing, isConfirmed, withdrawError } =
  useWithdrawCreatorFees(marketAddress)
```

### `useCreateMarket(factoryAddress)`
> Source: `hooks/useCreateMarket.ts`

Creates a new prediction market.

```typescript
const { createMarket, isCreating, isConfirmed } = useCreateMarket(factoryAddress)
// createMarket({ token, statement, collateral, odds, startTime, endTime })
```

### Admin Hooks
> Source: `hooks/useAdminActions.ts`

```typescript
const { resolveMarket, isLoading, isConfirmed, error } =
  useResolveMarket(factoryAddress, marketAddress)
// resolveMarket(outcome: number)  // 1 = CreatorWins, 2 = ChallengersWin

const { approvePayout, isLoading, isConfirmed, error } =
  useApprovePayout(factoryAddress, marketAddress)

const { rejectPayout, isLoading, isConfirmed, error } =
  useRejectPayout(factoryAddress, marketAddress)
// rejectPayout(reason: string)

const { cancelMarket, isLoading, isConfirmed, error } =
  useCancelMarket(factoryAddress, marketAddress)
```

## Utility Functions

### `calculatePayout(amount, odds, feeRate)`
> Source: `hooks/useMarket.ts`

Calculates net payout for a challenger bet.

```typescript
const payout = calculatePayout(
  parseEther('10'),    // bet amount
  parseEther('2'),     // 2.0x odds
  parseEther('0.05')   // 5% fee
)
// Returns: 19.5 USDT (20 gross - 0.5 fee)
```

### Config Utilities
> Source: `config/contracts.ts`

```typescript
formatWad(1500000000000000000n)  // "1.50"
parseWad("1.50")                 // 1500000000000000000n
formatOdds(2000000000000000000n) // "2.00x"
parseOdds("2.0")                 // 2000000000000000000n
```
