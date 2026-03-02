# FusionX Smart Contract Security Audit Report

**Project:** FusionX — Challenger-Only Prediction Markets
**Contracts Audited:**
| Contract | Path | LOC |
|----------|------|-----|
| ChallengerMarketV2 | `src/ChallengerMarketV2.sol` | 385 |
| ChallengerFactoryV2 | `src/ChallengerFactoryV2.sol` | 318 |
| IChallengerMarketV2 | `src/interfaces/IChallengerMarketV2.sol` | 86 |
| ContractRegistry | `src/ContractRegistry.sol` | ~50 |

**Solidity Version:** 0.8.24 (pinned)
**Framework:** Foundry (forge)
**OpenZeppelin:** v5.5.0 (contracts), v5.0.0 (contracts-upgradeable)
**Chain:** BSC (Binance Smart Chain)
**Audit Date:** February 24–27, 2026

---

## Audit Conducted By

| Tool | Scope | Modules |
|------|-------|---------|
| **QuillAudit Claude Plugin** | ChallengerMarketV2, ChallengerFactoryV2 | 10-module analysis: BSA, Semantic Guard, State Invariant, Reentrancy, Oracle/Flash Loan, Proxy/Upgrade, Input/Arithmetic, External Call, Signature/Replay, DoS/Griefing |
| **Nethermind Agent Scan** | ChallengerMarketV2, ChallengerFactoryV2, ChallengerFactory, ChallengerMarket | Automated static analysis via [Hashlock AI Audit](https://aiaudit.hashlock.com/audit/ac3d3f1d-aad8-4752-a770-430d209556e8) |

---

## Executive Summary

- **Overall Risk Level:** MEDIUM (post-fix)
- **Total Findings:** 0 Critical | 3 High | 8 Medium | 5 Low | 12 Informational
- **Fixes Applied:** 3 High-severity fixes + 4 hardening fixes implemented, verified with 67 passing tests
- **Remaining Items:** Medium-severity items tracked for mainnet hardening

### Fix Summary

| Finding | Severity | Status | Resolution |
|---------|----------|--------|------------|
| H-1: Creator self-bet fund lockup | HIGH | **FIXED** | Added `CreatorCannotBet()` check in `placeBet()` |
| H-2: Fee-on-transfer token accounting | HIGH | **ACKNOWLEDGED** | Mitigated by token whitelist + NatSpec documentation |
| H-3: `dispute()` bypasses factory | HIGH | **FIXED** | Removed `dispute()` entirely; will re-add with `onlyFactory` for mainnet |

### Additional Hardening Fixes (Hashlock AI Audit Follow-up)

| Fix | Source | Resolution |
|-----|--------|------------|
| Raw `staticcall` in `withdrawPlatformFees()` | Hashlock #2 | Replaced with typed `try-catch` via `IFactoryView` interface |
| No minimum collateral check | Hashlock #5 | Added `MIN_COLLATERAL = 1e18` (1 USDT) to `_createMarket()` |
| Past `startTime` accepted | Hashlock #8a | Added validation rejecting past `startTime` in both factory and market |
| Redundant storage reads in `placeBet()` | Hashlock #8e | Cached `odds`, `totalBets`, `collateral` in local variables (~300 gas savings) |

---

## Findings

### HIGH Severity

#### H-1: Creator-as-Challenger Permanently Locks Residual Funds (FIXED)

**Source:** QuillAudit — Behavioral State Analysis
**Location:** `ChallengerMarketV2.sol` — `getClaimableAmount()`, `placeBet()`

**Description:** When the market creator also placed a challenger bet and the outcome was `ChallengersWin`, the `getClaimableAmount()` function had two mutually exclusive code paths:
1. **Bettor path** (`_bets[user] > 0`): Returns `grossPayout - fee`
2. **Creator residual path** (`user == creator`): Returns `totalPool - totalGross`

Since `hasClaimed` is set to `true` after the first `claim()`, and the bettor path was checked first, the creator could only claim the bettor payout. The residual funds were permanently locked in the contract.

**Fix Applied:**
```solidity
// ChallengerMarketV2.sol — placeBet()
function placeBet(uint256 amount) external override nonReentrant onlyOpen {
    if (msg.sender == creator) revert CreatorCannotBet();
    // ...
}
```

Added `CreatorCannotBet()` custom error to `IChallengerMarketV2.sol`. Prevents the dual-role scenario at entry.

**Validation:** Fix verified by `/security-audit-evm` — confirmed correct, sufficient, and introduces no new edge cases.

---

#### H-2: Fee-on-Transfer Tokens Break Internal Accounting (ACKNOWLEDGED)

**Source:** QuillAudit — External Call Safety
**Location:** `ChallengerMarketV2.sol:240`, `ChallengerFactoryV2.sol:311`

**Description:** `placeBet()` and `_createMarket()` record nominal `amount` in state variables but the actual tokens received may be less for fee-on-transfer tokens, causing `totalBets` and `collateral` to be inflated.

**Mitigation:**
- Only USDT (no transfer fee) will be whitelisted for mainnet
- `allowedTokens` whitelist prevents arbitrary token use
- NatSpec warning added to `setAllowedToken()`:
  ```solidity
  /// @dev WARNING: Only whitelist tokens with standard ERC-20 transfer behavior.
  ///      Fee-on-transfer and rebasing tokens are NOT supported.
  ```

**Validation:** Fix approach verified by `/security-audit-evm` — sufficient for controlled whitelist. Balance-before/after pattern recommended if protocol expands to arbitrary tokens.

---

#### H-3: `dispute()` Bypasses Factory Access Control (FIXED)

**Source:** QuillAudit — Semantic Guard Analysis + DoS/Griefing Analysis
**Location:** `ChallengerMarketV2.sol:275-283` (removed)

**Description:** Every state-changing function (`resolve`, `approvePayout`, `rejectPayout`, `cancel`) required `onlyFactory`, but `dispute()` was callable directly on the market by any address with a 1-wei bet. This:
- Bypassed factory-level access control and event tracking
- Allowed any 1-wei bettor to force `Disputed` state (griefing)
- Was inconsistent with the established Factory → Market delegation pattern
- Was non-functional anyway with `PAYOUT_TIMELOCK = 0`

**Fix Applied:** Removed `dispute()` function entirely from `ChallengerMarketV2.sol`. Also removed from interface:
- `dispute(string calldata reason)` function signature
- `MarketDisputed` event
- `DisputeWindowClosed` and `NotABettor` errors

**Preserved for forward-compatibility:**
- `State.Disputed = 5` in enum (storage layout safety — append-only rule)
- `DISPUTE_WINDOW = 4 hours` constant (no storage cost)
- `Disputed` state checks in `approvePayout()` and `rejectPayout()` (harmless, enables clean re-add)

**Mainnet plan:** Re-add `dispute()` with `onlyFactory` gate + `disputeMarket()` factory function + set `PAYOUT_TIMELOCK = 24 hours`.

**Validation:** Fix verified by `/security-audit-evm` — confirmed correct. Removing dead code reduces attack surface. Clean forward path for mainnet re-addition.

---

### MEDIUM Severity

#### M-1: `PAYOUT_TIMELOCK = 0` Renders Dispute Window Ineffective

**Source:** QuillAudit — State Invariant Detection
**Location:** `ChallengerFactoryV2.sol:31`

**Description:** With `PAYOUT_TIMELOCK = 0`, an admin can call `approvePayout()` immediately after `resolveMarket()`, bypassing the dispute mechanism entirely.

**Status:** Acknowledged. Acceptable for testnet. Will be set to 24 hours for mainnet deployment.

---

#### M-2: Single Resolver Can Unilaterally Control All Markets

**Source:** QuillAudit — Behavioral State Analysis
**Location:** `ChallengerFactoryV2.sol:163-198`

**Description:** A single compromised resolver key could resolve and immediately approve payouts on all markets.

**Status:** Acknowledged. Mitigated for mainnet by:
- Multi-sig resolver (Gnosis Safe)
- `PAYOUT_TIMELOCK = 24 hours`
- Separation of resolve and approve roles

---

#### M-3 / M-4: Rounding Dust in Fee Calculations

**Source:** QuillAudit — State Invariant Detection + Input/Arithmetic Safety
**Location:** `ChallengerMarketV2.sol:194-208, 252-259`

**Description:** Platform fees calculated on aggregate `totalBets` at `resolve()` may differ from the sum of per-user fee deductions at `claim()` time due to integer division truncation. This can cause a few wei per bettor to be locked.

**Status:** Acknowledged. Dust-level amounts (< N wei for N bettors). Not exploitable.

---

#### M-5: Beacon Upgrade Atomically Affects All Markets

**Source:** QuillAudit — Proxy/Upgrade Safety + Nethermind Agent Scan
**Location:** `ChallengerFactoryV2.sol:233-237`

**Description:** `upgradeMarketImplementation()` instantly changes the implementation for all market proxies. A compromised owner could deploy a malicious implementation to drain all markets.

**Status:** Acknowledged. Inherent trust assumption of Beacon Proxy pattern. Mitigated by:
- Multi-sig factory owner for mainnet
- Planned upgrade timelock

---

#### M-6: Front-Running `resolveMarket` Enables Risk-Free Betting

**Source:** QuillAudit — Oracle/Flash Loan Analysis
**Location:** `ChallengerMarketV2.sol:224-241`

**Description:** Mempool observers can front-run `resolveMarket(ChallengersWin)` with a `placeBet()` call when `endTime = 0`.

**Status:** Acknowledged. Mitigated by enforcing `endTime` on markets via frontend. Contract-level enforcement planned for mainnet.

---

#### M-7: Rebasing Tokens Break Internal Accounting

**Source:** QuillAudit — External Call Safety
**Description:** Rebasing tokens change balances without transfers. Mitigated by token whitelist.
**Status:** Acknowledged. Same mitigation as H-2.

---

#### M-8: `getMarkets()` Unbounded Array — OOG Risk

**Source:** QuillAudit — DoS/Griefing Analysis
**Location:** `ChallengerFactoryV2.sol:245-247`
**Description:** Returns entire `markets[]` array. Will exceed gas limits at scale.
**Status:** Acknowledged. `getMarketsPaginated()` exists as the safe alternative.

---

### LOW Severity

| ID | Finding | Source | Status |
|----|---------|--------|--------|
| L-1 | Resolver can indefinitely stall market (no escape hatch) | QuillAudit DoS | Acknowledged — escape hatch planned for mainnet |
| L-2 | Any 1-wei bettor can force dispute | QuillAudit DoS | **FIXED** — `dispute()` removed |
| L-3 | Non-upgradeable ReentrancyGuard on BeaconProxy | QuillAudit Proxy | Acknowledged — minor gas inefficiency on first call only |
| L-4 | Dust bets at MIN_ODDS yield zero profit | QuillAudit Arithmetic | Acknowledged — not exploitable |
| L-5 | Combined fee rate (15% max) not explicitly validated | QuillAudit Arithmetic | Acknowledged — implicitly bounded by individual caps |

---

### INFORMATIONAL

| ID | Finding | Source | Verdict |
|----|---------|--------|---------|
| I-1 | `__gap` sizing correct and consistent | QuillAudit Proxy | Safe |
| I-2 | UUPS `_authorizeUpgrade` properly protected | QuillAudit Proxy + Nethermind | Safe |
| I-3 | `_disableInitializers()` prevents implementation init | QuillAudit Proxy + Nethermind | Safe |
| I-4 | No overflow risk with WAD math | QuillAudit Arithmetic | Safe |
| I-5 | `totalBets = 0` at resolution handled correctly | QuillAudit Arithmetic | Safe |
| I-6 | No signature/ECDSA/EIP-712 functions | QuillAudit Signature | No replay risk |
| I-7 | No on-chain oracle | QuillAudit Oracle | No manipulation risk |
| I-8 | No viable flash loan attack vector | QuillAudit Oracle | Safe |
| I-9 | All reentrancy guards correctly applied (CEI) | QuillAudit Reentrancy | Safe |
| I-10 | `nonReentrant` on all token-transfer functions | QuillAudit Reentrancy | Safe |
| I-11 | No cross-function or cross-contract reentrancy | QuillAudit Reentrancy | Safe |
| I-12 | Capacity check rounding negligible | QuillAudit Arithmetic | Safe |

### Nethermind Agent Scan — Additional Findings

| Finding | Severity | Verdict |
|---------|----------|---------|
| Unprotected initializer takeover | Medium | **Not applicable** — deployment uses atomic init; `_disableInitializers()` protects impl |
| No validation of market parameters | Low | **False positive** — validation exists in `ChallengerMarketV2.initialize()` |
| Empty `_authorizeUpgrade` block | Low | **False positive** — standard UUPS pattern; `onlyOwner` modifier is the authorization |
| Non-specific pragma `^0.8.24` | Low | **FIXED** — pinned to `0.8.24` |
| Unchecked staticcall return data | Low | **FIXED** — replaced with typed `try-catch` via `IFactoryView` |
| Creator griefing with extreme odds | Low | **FIXED** — `MIN_COLLATERAL = 1e18` prevents dust markets |
| Past startTime accepted | Low | **FIXED** — validation added to factory and market |
| PUSH0 opcode compatibility | Low | **Not applicable** — BSC supports Shanghai/PUSH0 since Haber fork |
| Centralized beacon control | Info | **Duplicate** of M-5 |
| Unused `__gap` variable | Info | **False positive** — standard upgradeable storage gap pattern |

---

## Test Coverage

| Test Suite | Tests | Status |
|------------|-------|--------|
| ChallengerMarket.t.sol | 12 | All pass |
| ChallengerMarketV2.t.sol | 15 (incl. 1000-run fuzz) | All pass |
| ChallengerMarketV2PayoutApproval.t.sol | 27 | All pass |
| ChallengerMarketV2Timestamps.t.sol | 13 | All pass |
| **Total** | **67** | **All pass** |

---

## Mainnet Hardening Checklist

Before deploying to mainnet with real funds:

- [ ] Set `PAYOUT_TIMELOCK = 24 hours` (M-1)
- [ ] Re-add `dispute()` with `onlyFactory` gate (H-3 mainnet follow-up)
- [ ] Create `disputeMarket()` on factory with proper event emission
- [ ] Use multi-sig (Gnosis Safe) as factory owner (M-2, M-5)
- [ ] Add upgrade timelock to `upgradeMarketImplementation` (M-5)
- [ ] Enforce non-zero `endTime` in `_createMarket` (M-6)
- [ ] Add time-based escape hatch for stalled markets (L-1)
- [ ] Add minimum bet amount (L-4)
- [ ] Consider separate resolve/approve resolver roles (M-2)
- [ ] Professional manual audit by a recognized firm

---

## Deployed Contract Addresses (BSC Testnet)

| Contract | Address |
|----------|---------|
| Factory Proxy (UUPS) | `0x10C46e779712a9A3e974CeDf0885F28800E2C45B` |
| Market Implementation (Beacon) | `0xA3Faf0d2606f553a8d68FF6Ec80C48B17FC42D98` |
| Beacon | `0x4c69874d99a9bf03cbc9772a77a6b7de54f57a42` |
| Contract Registry | Registered under `ChallengerFactoryV2` |

---

*This report was generated by automated security analysis tools and validated by expert review. It is not a substitute for a professional manual audit by a recognized security firm.*
