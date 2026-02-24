# ChallengerFactoryV2

> **Source**: `contracts/src/ChallengerFactoryV2.sol`
> **Pattern**: UUPS Upgradeable Proxy
> **Inherits**: `Initializable`, `OwnableUpgradeable`, `UUPSUpgradeable`, `ReentrancyGuard`

## Overview

The factory is the central hub of the FusionX protocol. It creates new markets, manages configuration, and provides the admin interface for resolving and managing markets. It also owns the `UpgradeableBeacon` that controls the market implementation.

## Constants

```solidity
uint256 public constant WAD = 1e18;                  // Fixed-point scale
uint256 public constant DEFAULT_PLATFORM_FEE = 0.05e18; // 5%
uint256 public constant MAX_PLATFORM_FEE = 0.1e18;      // 10%
uint256 public constant MAX_CREATOR_FEE = 0.05e18;      // 5%
uint256 public constant PAYOUT_TIMELOCK = 0;             // Disabled (24h for mainnet)
```

## State Variables

| Variable | Type | Description |
|----------|------|-------------|
| `marketBeacon` | `UpgradeableBeacon` | Beacon for all market proxies |
| `platformFeeRate` | `uint256` | Current platform fee rate (WAD) |
| `defaultCreatorFeeRate` | `uint256` | Default creator fee for new markets |
| `feeRecipient` | `address` | Address receiving platform fees |
| `resolvers` | `mapping(address => bool)` | Authorized resolver/admin addresses |
| `markets` | `address[]` | All created market addresses |
| `userMarkets` | `mapping(address => address[])` | Markets per creator |
| `allowedTokens` | `mapping(address => bool)` | Whitelisted betting tokens |
| `isMarket` | `mapping(address => bool)` | Tracks factory-created markets |

## Functions

### Market Creation

#### `createMarket`
```solidity
function createMarket(
    address token,
    string calldata statement,
    uint256 collateral,
    uint256 odds,
    uint256 startTime,
    uint256 endTime
) external nonReentrant returns (address market)
```
Creates a new market with default creator fee rate. Deploys a `BeaconProxy`, initializes it, and transfers collateral from the caller to the new market.

**Requirements**: Token must be whitelisted. Collateral > 0. Odds in range [1.01x, 100x]. If endTime > 0, must be in the future. If both times set, startTime < endTime.

#### `createMarketWithCustomFee`
```solidity
function createMarketWithCustomFee(
    address token, string calldata statement,
    uint256 collateral, uint256 odds,
    uint256 creatorFeeRate,
    uint256 startTime, uint256 endTime
) external nonReentrant returns (address market)
```
Same as `createMarket` but allows setting a custom creator fee rate (up to 5%).

### Market Management (Resolver-Only)

#### `resolveMarket`
```solidity
function resolveMarket(address market, IChallengerMarketV2.Outcome _outcome) external onlyResolver
```
Declares the market outcome. Market transitions from `Open` → `PendingApproval`. Fees are calculated at this point.

#### `approvePayout`
```solidity
function approvePayout(address market) external onlyResolver
```
Approves the resolution after optional timelock period. Market transitions from `PendingApproval` → `Approved`.

#### `rejectPayout`
```solidity
function rejectPayout(address market, string calldata reason) external onlyResolver
```
Rejects the resolution with a reason. Market transitions to `Rejected`. No timelock — admin can reject immediately to protect users.

#### `cancelMarket`
```solidity
function cancelMarket(address market) external onlyResolver
```
Cancels an open market. All participants can claim refunds.

### Admin Functions (Owner-Only)

| Function | Description |
|----------|-------------|
| `setResolver(address, bool)` | Add/remove resolver addresses |
| `setFeeRecipient(address)` | Update platform fee recipient |
| `setPlatformFeeRate(uint256)` | Update platform fee rate (max 10%) |
| `setDefaultCreatorFeeRate(uint256)` | Update default creator fee (max 5%) |
| `setAllowedToken(address, bool)` | Whitelist/delist betting tokens |
| `upgradeMarketImplementation(address)` | Upgrade beacon to new market impl |

### View Functions

| Function | Returns |
|----------|---------|
| `getMarketsCount()` | Total number of markets |
| `getMarkets()` | All market addresses |
| `getUserMarkets(address)` | Markets created by a user |
| `getMarketsPaginated(offset, limit)` | Paginated market list |
| `getMarketImplementation()` | Current beacon implementation address |

## Events

```solidity
event MarketCreated(address indexed market, address indexed creator,
    address token, string statement, uint256 collateral,
    uint256 odds, uint256 startTime, uint256 endTime);
event MarketResolved(address indexed market, Outcome outcome);
event MarketCancelled(address indexed market);
event PayoutApproved(address indexed market, address indexed admin);
event PayoutRejected(address indexed market, address indexed admin, string reason);
event ResolverUpdated(address indexed resolver, bool status);
event FeeRecipientUpdated(address indexed newRecipient);
event PlatformFeeRateUpdated(uint256 newRate);
event DefaultCreatorFeeRateUpdated(uint256 newRate);
event TokenWhitelisted(address indexed token, bool status);
event BeaconUpgraded(address indexed newImplementation);
```
