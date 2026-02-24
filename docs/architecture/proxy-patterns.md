# Proxy & Upgrade Patterns

## Two-Layer Proxy Architecture

FusionX uses two distinct proxy patterns for different upgradeability needs:

### 1. UUPS Proxy — Factory

The `ChallengerFactoryV2` is deployed behind a UUPS (Universal Upgradeable Proxy Standard) proxy.

```
┌──────────────┐     delegatecall     ┌─────────────────────┐
│  ERC1967     │ ──────────────────── │ ChallengerFactoryV2 │
│  Proxy       │                      │  (implementation)    │
└──────────────┘                      └─────────────────────┘
```

- **How it works**: The proxy stores the implementation address in a standard ERC1967 slot. All calls are delegated to the implementation.
- **Who can upgrade**: Only the factory owner via `_authorizeUpgrade()` (inherited from `UUPSUpgradeable`)
- **Use case**: One-off upgrades to the factory's own logic (adding new admin functions, changing market creation logic, etc.)

### 2. Beacon Proxy — Markets

Each market is a `BeaconProxy` that reads its implementation from an `UpgradeableBeacon`.

```
┌──────────┐     ┌──────────┐     ┌──────────┐
│ Market 1 │     │ Market 2 │     │ Market N │
│ (Beacon  │     │ (Beacon  │     │ (Beacon  │
│  Proxy)  │     │  Proxy)  │     │  Proxy)  │
└────┬─────┘     └────┬─────┘     └────┬─────┘
     │                │                │
     └────────┬───────┘                │
              ▼                        │
     ┌────────────────┐               │
     │ Upgradeable    │◄──────────────┘
     │ Beacon         │
     └───────┬────────┘
             │ implementation()
             ▼
     ┌────────────────────┐
     │ ChallengerMarketV2 │
     │ (single impl)      │
     └────────────────────┘
```

- **How it works**: Each BeaconProxy calls `beacon.implementation()` on every delegatecall to find the current implementation address.
- **Who can upgrade**: The factory (beacon owner) via `marketBeacon.upgradeTo(newImpl)`
- **Key benefit**: One upgrade transaction updates ALL markets simultaneously. No need to upgrade each market individually.
- **Use case**: Bug fixes, new features, access control changes (like the resolver check for fee withdrawal)

## Storage Layout

Both patterns use delegatecall, which means storage lives in the proxy (market) contract, not the implementation.

### ChallengerMarketV2 Storage Slots

| Slot | Variable | Type |
|------|----------|------|
| 0 | creator | address |
| 1 | _token | IERC20 |
| 2 | factory | address |
| 3 | statement | string |
| 4 | collateral | uint256 |
| 5 | odds | uint256 |
| 6 | state + outcome | packed (uint8 + uint8) |
| 7 | platformFeeRate | uint256 |
| 8 | creatorFeeRate | uint256 |
| 9 | feeRecipient | address |
| 10 | totalBets | uint256 |
| 11 | _bets | mapping |
| 12 | hasClaimed | mapping |
| 13 | accumulatedPlatformFees | uint256 |
| 14 | accumulatedCreatorFees | uint256 |
| 15 | resolvedAt | uint256 |
| 16 | startTime | uint256 |
| 17 | endTime | uint256 |
| 18-56 | __gap | uint256[39] (reserved) |

The `__gap` array reserves storage slots for future upgrades without shifting existing state.

## Upgrade Process

### Upgrading Market Implementation (Beacon)

```bash
# 1. Deploy new implementation
forge create src/ChallengerMarketV2.sol:ChallengerMarketV2 \
  --rpc-url <RPC_URL> --keystore <KEYSTORE> --broadcast

# 2. Upgrade beacon (via factory)
cast send <FACTORY_PROXY> "upgradeMarketImplementation(address)" <NEW_IMPL> \
  --rpc-url <RPC_URL> --keystore <KEYSTORE>

# 3. Verify
cast call <FACTORY_PROXY> "getMarketImplementation()(address)" \
  --rpc-url <RPC_URL>
```

### Upgrading Factory (UUPS)

```bash
# 1. Deploy new factory implementation
forge create src/ChallengerFactoryV2.sol:ChallengerFactoryV2 \
  --rpc-url <RPC_URL> --keystore <KEYSTORE> --broadcast

# 2. Upgrade via UUPS
cast send <FACTORY_PROXY> "upgradeToAndCall(address,bytes)" <NEW_IMPL> "0x" \
  --rpc-url <RPC_URL> --keystore <KEYSTORE>
```

## Important Considerations

- **Storage compatibility**: New implementation must maintain the same storage layout. Only append new variables before `__gap` and reduce `__gap` size accordingly.
- **Initializer safety**: Implementation constructors call `_disableInitializers()` to prevent direct initialization of the logic contract.
- **Beacon ownership**: The beacon is owned by the factory contract, not an EOA. Upgrades go through the factory's `upgradeMarketImplementation()` function.
