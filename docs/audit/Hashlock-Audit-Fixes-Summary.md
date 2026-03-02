# Hashlock AI Audit — Fixes Summary

**Audit Tool:** [Hashlock AI Audit](https://aiaudit.hashlock.com/audit/ac3d3f1d-aad8-4752-a770-430d209556e8)
**Contracts:** ChallengerMarketV2, ChallengerFactoryV2, IChallengerMarketV2.sol
**Date:** February 27, 2026

---

## Overview

Hashlock's automated analysis produced 12 findings across the FusionX contract suite. After triage, 4 were implemented as fixes, 3 were dismissed as false positives or not applicable, 2 were duplicates of existing findings, and 3 were acknowledged for mainnet hardening.

| Outcome | Count |
|---------|-------|
| Fixed | 4 |
| False positive / Not applicable | 3 |
| Duplicate of existing finding | 2 |
| Acknowledged (mainnet) | 3 |

---

## Findings & Disposition

### Fixed

**1. Unchecked `staticcall` return data in `withdrawPlatformFees()`** — Low
The market contract used raw `staticcall` + `abi.decode` to query the factory's `owner()`, `resolvers()`, and `feeRecipient()`. Malformed return data could cause silent failures or unexpected decoding behavior. Replaced with a typed `IFactoryView` interface using Solidity's `try-catch` pattern, which handles ABI decoding failures gracefully.

**2. No minimum collateral enforced in market creation** — Low
A creator could open a market with dust-level collateral (e.g., 1 wei), making the market economically meaningless and potentially used for griefing or spam. Added a `MIN_COLLATERAL = 1e18` (1 USDT) constant to the factory's `_createMarket()` function.

**3. Past `startTime` accepted in market creation** — Low
Both the factory and market `initialize()` validated `endTime` but did not reject a `startTime` that had already passed. A market created with a past `startTime` would accept bets immediately, which contradicts the creator's intent of a delayed start. Added `startTime > 0 && startTime <= block.timestamp` validation to both factory and market.

**4. Redundant storage reads in `placeBet()`** — Gas optimization
The `placeBet()` function read `odds`, `totalBets`, and `collateral` from storage multiple times across capacity checks and liability calculations. Each warm SLOAD costs 100 gas. Cached all three into local variables at the top of the function, saving approximately 300 gas per bet.

---

### False Positive / Not Applicable

**5. Integer overflow in bet capacity calculation** — Medium (reported)
The audit flagged potential overflow in `amount * odds` within `placeBet()`. This is a false positive — with Solidity 0.8.24's built-in overflow checks, `uint256` overflow would require `amount * odds > 2^256`, which is impossible with any real token supply. Even at `MAX_ODDS = 100e18` and total USDT supply (~40B), the product is ~4e37, far below `2^256` (~1.15e77).

**6. Missing event for state inconsistency on transfer failure** — Medium (reported)
The audit suggested that if `safeTransfer` fails after state changes in `claim()`, the state would be inconsistent. This is a false positive — EVM transactions are atomic. If `safeTransfer` reverts, the entire transaction (including state changes) is rolled back. There is no partial execution.

**7. PUSH0 opcode compatibility** — Low (reported)
Flagged as a potential issue for chains that don't support the Shanghai EVM upgrade. Not applicable — BSC has supported PUSH0 since the Haber hard fork. The contracts compile with Solidity 0.8.24 which uses PUSH0 by default.

---

### Duplicate of Existing Finding

**8. Centralized beacon upgrade control** — Info
The factory owner can atomically upgrade the market implementation for all proxies. This is a duplicate of M-5 in the main audit report. Mitigated for mainnet by multi-sig ownership and a planned upgrade timelock.

**9. Unused `__gap` variable** — Info
Flagged the `uint256[39] private __gap` and `uint256[44] private __gap` storage gaps as unused variables. This is a false positive — storage gaps are a standard pattern for upgradeable contracts to reserve storage slots for future state variables without breaking layout.

---

### Acknowledged (Mainnet Hardening)

**10. Unprotected initializer takeover** — Medium (reported)
The audit flagged that the implementation contracts' `initialize()` could be called by an attacker. In practice, this is mitigated by `_disableInitializers()` in both constructors, and the deployment uses atomic initialization (proxy + init in one transaction). No action needed for testnet; multi-sig deployment verification planned for mainnet.

**11. Resolver front-running `resolveMarket`** — Medium (reported, duplicate of M-6)
When `endTime = 0`, mempool observers can front-run a `resolveMarket(ChallengersWin)` transaction with a `placeBet()` for risk-free profit. Currently mitigated by enforcing `endTime` via the frontend. Contract-level enforcement of non-zero `endTime` is planned for mainnet.

**12. Empty `_authorizeUpgrade` block** — Low (reported)
The UUPS `_authorizeUpgrade(address)` function has an empty body. This is a false positive — the `onlyOwner` modifier on the function IS the authorization. This is the standard OpenZeppelin UUPS pattern.

---

## Verification

All fixes were validated through:
- 67 Foundry unit tests (including 1000-run fuzz tests) — all passing
- 33 on-chain simulation tests against live BSC testnet state — all passing
- 5 broadcast transaction flows confirmed on-chain (create, resolve, approve, claim, refund, cancel)

Deployed to BSC testnet on February 27, 2026:
- Market Implementation: `0x7Da51C06f8f1CF70b891E0aCB889ACa99D57AA6E`
- Factory Implementation: `0xe5222c348f42A0484d54368838421aE696FF030D`
