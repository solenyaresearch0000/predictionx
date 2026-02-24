# ChallengerMarketV2

> **Source**: `contracts/src/ChallengerMarketV2.sol`
> **Pattern**: Beacon Proxy (each market is a `BeaconProxy`)
> **Inherits**: `IChallengerMarketV2`, `Initializable`, `ReentrancyGuard`

## Overview

Each prediction market is an individual instance of this contract, deployed as a `BeaconProxy`. It holds all market-specific state: bets, collateral, fees, and outcome. The implementation is shared across all markets via the beacon.

## Constants

```solidity
uint256 public constant WAD = 1e18;           // Fixed-point scale
uint256 public constant MIN_ODDS = 1.01e18;   // Minimum odds (1.01x)
uint256 public constant MAX_ODDS = 100e18;    // Maximum odds (100x)
uint256 public constant DISPUTE_WINDOW = 4 hours; // Dispute period (deactivated in frontend)
```

## State Machine

```solidity
enum State {
    Open,             // 0 - Accepting bets
    Resolved,         // 1 - LEGACY: pre-upgrade markets only
    Cancelled,        // 2 - Refunds available
    PendingApproval,  // 3 - Outcome declared, awaiting admin
    Approved,         // 4 - Claims open
    Disputed,         // 5 - Bettor disputed (deactivated)
    Rejected          // 6 - Admin rejected, refunds available
}

enum Outcome {
    None,             // Not yet resolved
    CreatorWins,      // Creator's statement was correct
    ChallengersWin    // Creator's statement was wrong
}
```

## Initialization

Markets are initialized by the factory during creation:

```solidity
function initialize(
    address creator_,
    address token_,
    string calldata statement_,
    uint256 collateral_,
    uint256 odds_,
    uint256 platformFeeRate_,
    uint256 creatorFeeRate_,
    address feeRecipient_,
    uint256 startTime_,
    uint256 endTime_
) external initializer
```

Parameters are set once and are immutable for the lifetime of the market.

## Core Functions

### `placeBet(uint256 amount)`

Places a challenger bet against the creator's statement.

```solidity
function placeBet(uint256 amount) external nonReentrant onlyOpen
```

**Checks**:
- Market is `Open`
- Amount > 0
- Current time is within `[startTime, endTime]` window
- Bet does not exceed remaining capacity

**Capacity calculation**:
```
remainingCapacity = (collateral - currentLiability) × WAD / odds
currentLiability = totalBets × odds / WAD
```

### `claim()`

Winners claim their payouts after approval.

```solidity
function claim() external nonReentrant onlyApproved
```

**Payout calculation** (see `getClaimableAmount`):

If **ChallengersWin**:
```
grossPayout = betAmount × odds / WAD
profit = grossPayout - betAmount
fee = profit × platformFeeRate / WAD
netPayout = grossPayout - fee
```

If **CreatorWins**:
```
creatorPayout = collateral + totalBets - platformFee - creatorFee
```

### `refund()`

Full refund after cancellation or rejection.

```solidity
function refund() external nonReentrant onlyCancelledOrRejected
```

Returns: creator gets collateral back, challengers get their bet amounts back.

### `withdrawPlatformFees()`

Withdraws accumulated platform fees.

```solidity
function withdrawPlatformFees() external nonReentrant
```

**Authorization** (checked in order):
1. `msg.sender == feeRecipient` → fees sent to feeRecipient
2. `msg.sender == factory.owner()` → fees sent to factory's current feeRecipient
3. `factory.resolvers(msg.sender) == true` → fees sent to factory's current feeRecipient
4. Otherwise → reverts with `Unauthorized`

### `withdrawCreatorFees()`

Withdraws accumulated creator fees. Only callable by the market creator.

```solidity
function withdrawCreatorFees() external nonReentrant
```

### `resolve(Outcome _outcome)`

Called by the factory to declare the outcome. **Factory-only**.

```solidity
function resolve(Outcome _outcome) external onlyFactory onlyOpen
```

Calculates fees at resolution time:
- If CreatorWins: `platformFee = totalBets × rate`, `creatorFee = totalBets × rate`
- If ChallengersWin: `platformFee = profit × rate`, `creatorFee = 0`

### `dispute(string calldata reason)`

Allows a bettor to dispute during the 4-hour window. **Currently deactivated in frontend**.

```solidity
function dispute(string calldata reason) external
```

## View Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `creator()` | `address` | Market creator |
| `token()` | `address` | Betting token address |
| `statement()` | `string` | Market question/statement |
| `collateral()` | `uint256` | Creator's staked collateral |
| `odds()` | `uint256` | Fixed odds (WAD format) |
| `state()` | `State` | Current market state |
| `outcome()` | `Outcome` | Declared outcome |
| `totalBets()` | `uint256` | Sum of all challenger bets |
| `remainingCapacity()` | `uint256` | Max additional bets accepted |
| `totalPool()` | `uint256` | collateral + totalBets |
| `getBet(address)` | `uint256` | User's bet amount |
| `getClaimableAmount(address)` | `uint256` | User's claimable payout |
| `resolvedAt()` | `uint256` | Timestamp of resolution |
| `startTime()` | `uint256` | Betting window start (0 = immediate) |
| `endTime()` | `uint256` | Betting window end (0 = no deadline) |

## Events

```solidity
event BetPlaced(address indexed bettor, uint256 amount);
event MarketResolved(Outcome indexed outcome);
event PayoutApproved();
event PayoutRejected(string reason);
event MarketDisputed(address indexed disputer, string reason);
event Claimed(address indexed user, uint256 amount);
event MarketCancelled();
event Refunded(address indexed user, uint256 amount);
event FeesWithdrawn(address indexed recipient, uint256 amount);
```
