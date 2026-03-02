# QuillShield Comprehensive Audit Report

**Project:** FusionX — Challenger-Only Prediction Markets
**Contracts Audited:**
- `ChallengerMarketV2.sol` (Beacon Proxy implementation)
- `ChallengerFactoryV2.sol` (UUPS Proxy)

**Solidity:** ^0.8.24
**OpenZeppelin:** v5.5.0 (contracts), v5.0.0 (contracts-upgradeable)
**Chain:** BSC Testnet (97)
**Date:** 2026-02-24
**Auditor:** QuillShield (10-module automated analysis)

---

## Executive Summary

- **Overall Risk Level:** MEDIUM
- **Findings:** 0 critical, 3 high, 8 medium, 5 low, 12 informational
- **Recommended Actions (Top 5):**
  1. Document or restrict creator-as-challenger to prevent residual fund lockup
  2. Enforce `endTime` on all markets to prevent resolution front-running
  3. Whitelist only known-safe ERC-20 tokens (no fee-on-transfer / rebasing)
  4. Add beacon upgrade timelock to protect users from instant implementation swaps
  5. Set `PAYOUT_TIMELOCK` to 24 hours before mainnet deployment

---

## Finding Summary Table

| # | Title | Severity | Module | Impact |
|---|-------|----------|--------|--------|
| H-1 | Creator-as-challenger locks residual funds on ChallengersWin | HIGH | BSA | Permanent fund lockup |
| H-2 | Fee-on-transfer tokens break internal accounting | HIGH | External Call | Loss of funds for last claimer |
| H-3 | `dispute()` bypasses factory — no `onlyFactory` gate | HIGH | Semantic Guard | Unauthorized state transition |
| M-1 | `PAYOUT_TIMELOCK = 0` renders dispute window ineffective | MEDIUM | State Invariant | Governance bypass |
| M-2 | Single resolver can unilaterally drain all markets | MEDIUM | BSA | Centralization risk |
| M-3 | Rounding dust in ChallengersWin causes token lockup | MEDIUM | State Invariant | Dust-level fund lockup |
| M-4 | Fee calculation mismatch between aggregate and per-user | MEDIUM | Input/Arithmetic | Last claimer shortfall |
| M-5 | Beacon upgrade atomically affects all in-progress markets | MEDIUM | Proxy/Upgrade | Instant rug vector (trust assumption) |
| M-6 | Front-running `resolveMarket` enables risk-free betting | MEDIUM | Oracle/Flash Loan | MEV extraction |
| M-7 | Rebasing tokens break internal accounting | MEDIUM | External Call | Accounting desync |
| M-8 | `getMarkets()` unbounded array — OOG on large deployments | MEDIUM | DoS/Griefing | View function DoS |
| L-1 | Resolver can indefinitely stall market (no escape hatch) | LOW | DoS/Griefing | User fund lockup |
| L-2 | Any 1-wei bettor can force dispute | LOW | DoS/Griefing | Griefing vector |
| L-3 | Non-upgradeable ReentrancyGuard on BeaconProxy | LOW | Proxy/Upgrade | Minor gas inefficiency on first call |
| L-4 | Dust bets at MIN_ODDS yield zero profit | LOW | Input/Arithmetic | Economically useless |
| L-5 | Combined fee rate (15% max) not explicitly validated | LOW | Input/Arithmetic | Implicit bound only |
| I-1 | `__gap` sizing is correct and consistent | INFO | Proxy/Upgrade | — |
| I-2 | UUPS `_authorizeUpgrade` properly protected | INFO | Proxy/Upgrade | — |
| I-3 | `_disableInitializers()` prevents implementation init | INFO | Proxy/Upgrade | — |
| I-4 | No overflow risk with WAD math at realistic amounts | INFO | Input/Arithmetic | — |
| I-5 | `totalBets = 0` at resolution handled correctly | INFO | Input/Arithmetic | — |
| I-6 | No signature/ECDSA/EIP-712 functions — no replay risk | INFO | Signature/Replay | — |
| I-7 | No on-chain oracle — no price manipulation risk | INFO | Oracle/Flash Loan | — |
| I-8 | No viable flash loan attack vector | INFO | Oracle/Flash Loan | — |
| I-9 | All reentrancy guards correctly applied (CEI compliant) | INFO | Reentrancy | — |
| I-10 | `nonReentrant` on all token-transfer functions | INFO | Reentrancy | — |
| I-11 | No cross-function or cross-contract reentrancy vectors | INFO | Reentrancy | — |
| I-12 | Capacity check rounding (N wei over N bets) — negligible | INFO | Input/Arithmetic | — |

---

## Detailed Findings

### Module 1: Behavioral State Analysis (BSA)

#### H-1: Creator-as-Challenger Locks Residual Funds on ChallengersWin (HIGH)

**Location:** `ChallengerMarketV2.sol:191-218` — `getClaimableAmount()`

**Description:** When the creator also places a challenger bet and the outcome is `ChallengersWin`, the `getClaimableAmount()` function has two code paths for the creator:

1. **As bettor** (lines 205-208): Returns `grossPayout - fee` based on their bet
2. **As creator** (lines 198-201): Returns `totalPool - totalGross` (residual)

Since `hasClaimed` is set to `true` after the first `claim()`, the creator can only execute one path. If they claim as a bettor first (which is the natural code path since `_bets[creator] > 0`), the residual funds intended for the creator role are permanently locked.

**Impact:** Permanent loss of residual funds for creators who also bet on their own markets.

**Recommendation:** Either:
- (a) Prevent creators from placing bets on their own markets (`require(msg.sender != creator)` in `placeBet`)
- (b) Combine both payouts into a single claim when `user == creator && _bets[creator] > 0`

---

#### M-2: Single Resolver Can Unilaterally Drain All Markets (MEDIUM)

**Location:** `ChallengerFactoryV2.sol:163-198`

**Description:** A compromised or malicious resolver can:
1. Call `resolveMarket(market, ChallengersWin)` on any open market
2. Immediately call `approvePayout(market)` (since `PAYOUT_TIMELOCK = 0`)
3. Claim winnings if they had placed bets, or collude with bettors

There is no multi-sig requirement, no timelock, and no separation of duties between resolve and approve.

**Impact:** Complete protocol fund loss if a single resolver key is compromised.

**Recommendation:**
- Set `PAYOUT_TIMELOCK = 24 hours` before mainnet
- Consider requiring different resolvers for resolve vs approve
- Add a multi-sig requirement for high-value markets

---

### Module 2: Semantic Guard Analysis

#### H-3: `dispute()` Bypasses Factory — No `onlyFactory` Gate (HIGH)

**Location:** `ChallengerMarketV2.sol:275-283`

**Description:** Every other state-changing admin function (`resolve`, `approvePayout`, `rejectPayout`, `cancel`) requires the `onlyFactory` modifier, meaning they must be called through the factory's role-checked functions. However, `dispute()` is callable directly on the market contract by any address with a non-zero bet, bypassing the factory entirely.

**Consistency violation:** All other state transitions go through Factory → Market. `dispute()` goes User → Market directly.

**Impact:** While the function does check `_bets[msg.sender] > 0`, the inconsistency means:
- Factory has no event emission for disputes (no `MarketDisputed` event on factory)
- Factory cannot add additional validation (e.g., minimum bet threshold for disputes)
- The `isMarket` check that other operations perform is bypassed

**Recommendation:** Either:
- (a) Add `onlyFactory` to `dispute()` and create a corresponding `disputeMarket()` on the factory
- (b) Document the intentional design decision and add factory-level event forwarding

---

### Module 3: State Invariant Detection

#### M-1: `PAYOUT_TIMELOCK = 0` Renders Dispute Window Ineffective (MEDIUM)

**Location:** `ChallengerFactoryV2.sol:31` — `PAYOUT_TIMELOCK = 0`

**Description:** The dispute window (`DISPUTE_WINDOW = 4 hours`) allows bettors to challenge a resolution. However, with `PAYOUT_TIMELOCK = 0`, an admin can call `approvePayout()` immediately after `resolveMarket()` in the same block, bypassing the entire dispute mechanism.

**State invariant violated:** The design intent is `resolvedAt + DISPUTE_WINDOW < approveTime`, but the actual enforcement is `resolvedAt + PAYOUT_TIMELOCK <= approveTime`, which with `PAYOUT_TIMELOCK = 0` allows instant approval.

**Impact:** The dispute mechanism exists in code but provides zero protection. Users cannot meaningfully dispute resolutions.

**Recommendation:** Set `PAYOUT_TIMELOCK >= DISPUTE_WINDOW` (i.e., `>= 4 hours`, ideally 24 hours) before deploying with real funds.

---

#### M-3: Rounding Dust in ChallengersWin Causes Token Lockup (MEDIUM)

**Location:** `ChallengerMarketV2.sol:194-208, 252-259`

**Description:** At `resolve()` time, fees are calculated on aggregated values:
```solidity
accumulatedPlatformFees = ((totalBets * odds / WAD) - totalBets) * platformFeeRate / WAD
```

At `claim()` time, per-user fees are calculated individually:
```solidity
fee = ((userBet * odds / WAD) - userBet) * platformFeeRate / WAD
```

Due to integer division truncation, `sum(per-user fees) <= aggregate fees`. The difference (typically a few wei per bettor) is deducted from the pool via `accumulatedPlatformFees` but never actually withheld from any individual claimer. This creates a small deficit that compounds with each bettor.

**Impact:** The last claimer (or the platform fee withdrawal) may face insufficient token balance. Dust-level amounts, but grows linearly with bettor count.

**Recommendation:**
- (a) Calculate platform fees as the sum of per-user fees at resolve time, OR
- (b) Have `withdrawPlatformFees()` take `min(accumulatedPlatformFees, token.balanceOf(this))`, OR
- (c) Accept the dust risk and document it (since amounts are negligible for realistic bettor counts)

---

### Module 4: Reentrancy Pattern Analysis

#### I-9, I-10, I-11: All Reentrancy Checks Pass (INFO)

**Description:** Comprehensive analysis of all external calls confirms:

| Function | `nonReentrant` | CEI Order | Safe |
|----------|---------------|-----------|------|
| `placeBet()` | Yes | State updates → `safeTransferFrom` | Yes |
| `claim()` | Yes | `hasClaimed = true` → `safeTransfer` | Yes |
| `refund()` | Yes | `hasClaimed = true` → `safeTransfer` | Yes |
| `withdrawPlatformFees()` | Yes | `fees = 0` → `safeTransfer` | Yes |
| `withdrawCreatorFees()` | Yes | `fees = 0` → `safeTransfer` | Yes |
| `createMarket()` | Yes | Proxy deploy → `safeTransferFrom` | Yes |

No ERC-777 hook vectors, no cross-function reentrancy paths, no read-only reentrancy concerns. All state mutations occur before external calls. **The contract is fully CEI-compliant.**

---

### Module 5: Oracle & Flash Loan Analysis

#### I-7: No On-Chain Oracle (INFO)

Resolution is entirely manual via authorized resolvers. No Chainlink feeds, no TWAP, no on-chain price dependencies. Odds are static and set at market creation.

#### I-8: No Flash Loan Attack Vector (INFO)

Flash-loan attacks require same-transaction profit extraction. Since:
- `placeBet()` locks tokens in the contract (no same-tx withdrawal)
- `resolve()` requires `onlyResolver` + `onlyFactory`
- `claim()` requires `Approved` state (separate tx from resolve)
- `refund()` requires `Cancelled` or `Rejected` state

An attacker cannot flash-loan → bet → resolve → claim in a single transaction.

#### M-6: Front-Running `resolveMarket` Enables Risk-Free Betting (MEDIUM)

**Location:** `ChallengerMarketV2.sol:224-241` (placeBet), `ChallengerFactoryV2.sol:163-170` (resolveMarket)

**Description:** A mempool observer can see a `resolveMarket(market, ChallengersWin)` transaction and front-run it with a `placeBet()` call, placing a guaranteed-winning bet before the resolution confirms. BSC has public mempools and cheap gas, making this practical.

**Conditions for exploitation:**
- Market has `endTime = 0` (no betting deadline) — which is the default
- Resolver submits resolution to public mempool (not via private relay)

**Impact:** Risk-free profit extraction via MEV. Attacker captures value from the creator's collateral.

**Recommendation:**
- (a) Enforce non-zero `endTime` on all markets, OR
- (b) Add a mandatory `betCutoff` period (e.g., last 1 hour before resolution, betting is paused), OR
- (c) Require resolvers to use private transaction submission (Flashbots-equivalent on BSC)

---

### Module 6: Proxy & Upgrade Safety

#### M-5: Beacon Upgrade Atomically Affects All Markets (MEDIUM)

**Location:** `ChallengerFactoryV2.sol:233-237`

**Description:** `upgradeMarketImplementation()` calls `marketBeacon.upgradeTo()`, which instantly changes the implementation for ALL existing market proxies. A malicious or compromised owner could deploy an implementation containing `function drain() external { token.transfer(attacker, balance); }`, instantly gaining access to all market funds.

This is an inherent property of the Beacon Proxy pattern — the beacon owner has god-mode over all proxies.

**Impact:** Total protocol fund loss if factory owner key is compromised.

**Recommendation:**
- Add a timelock (e.g., 48 hours) to `upgradeMarketImplementation` so users can exit before a new implementation takes effect
- Use a multi-sig as factory owner
- Document this trust assumption prominently

---

#### L-3: Non-Upgradeable ReentrancyGuard on BeaconProxy (LOW)

**Location:** `ChallengerMarketV2.sol:18` — `contract ChallengerMarketV2 is ... ReentrancyGuard`

**Description:** Uses `@openzeppelin/contracts/utils/ReentrancyGuard.sol` (non-upgradeable) instead of `ReentrancyGuardUpgradeable`. In OZ v5.5.0, this uses ERC-7201 namespaced storage (no collision risk), but the constructor sets `_status = NOT_ENTERED` only on the implementation — not on proxies.

The first `nonReentrant` call on each proxy starts with `_status = 0` instead of `1`, causing a slightly higher gas cost (cold write `0 → 2 → 1` vs warm `1 → 2 → 1`). Functionally safe since `0 != 2` passes the reentrancy check.

**Impact:** ~2,100 extra gas on the very first `nonReentrant` call per proxy. No security impact.

**Recommendation:** Consider switching to `ReentrancyGuardUpgradeable` with `__ReentrancyGuard_init()` in `initialize()`.

---

#### I-1: `__gap` Sizing Correct (INFO)

Market: 18 explicit variables + 39 gap = 57 slots. Gap correctly reduced by 3 for `resolvedAt`, `startTime`, `endTime`.
Factory: 8 explicit variables + 44 gap = 52 slots. Consistent internal convention.

#### I-2: UUPS `_authorizeUpgrade` Protected (INFO)

`_authorizeUpgrade(address)` is `onlyOwner`. Cannot be bricked. `upgradeToAndCall` verifies `proxiableUUID()` on new implementation.

#### I-3: `_disableInitializers()` Applied (INFO)

Both contracts call `_disableInitializers()` in constructors. Implementation contracts cannot be initialized directly.

---

### Module 7: Input & Arithmetic Safety

#### M-4: Fee Calculation Mismatch Between Aggregate and Per-User (MEDIUM)

**Location:** `ChallengerMarketV2.sol:252-259` (resolve), `ChallengerMarketV2.sol:205-208` (getClaimableAmount)

**Description:** Same root cause as M-3. At resolve time, `accumulatedPlatformFees` is computed on aggregated `totalBets`. At claim time, each user's fee deduction is computed on their individual `userBet`. Due to integer truncation:

```
sum(floor(userBet_i * odds / WAD - userBet_i) * feeRate / WAD) <= floor((totalBets * odds / WAD - totalBets) * feeRate / WAD)
```

The aggregate platform fee may be up to N wei larger than the sum of individual deductions (N = number of bettors).

**Impact:** Last claimer or fee withdrawer faces insufficient balance. Amounts are dust-level but non-zero.

**Recommendation:** See M-3 recommendations.

---

#### L-4: Dust Bets at MIN_ODDS Yield Zero Profit (LOW)

**Location:** `ChallengerMarketV2.sol:229`

**Description:** At `odds = 1.01e18`, a bet of 1 wei produces `grossPayout = 1 * 1.01e18 / 1e18 = 1` (truncated). Profit = 0. Fee = 0. The user pays gas for zero economic gain.

**Impact:** No vulnerability — economically useless but not exploitable. Users waste gas.

**Recommendation:** Consider minimum bet amount validation (e.g., `require(amount >= 1e15)`).

---

#### L-5: Combined Fee Rate Not Explicitly Validated (LOW)

**Location:** `ChallengerFactoryV2.sol:215-225`

**Description:** `platformFeeRate` max is 10%, `creatorFeeRate` max is 5%, but combined max (15%) is not explicitly checked. The individual caps implicitly bound the sum.

**Impact:** No arithmetic issue — the combined rate is safe. But lack of explicit validation could surprise users.

**Recommendation:** Add a comment or explicit combined check: `require(platformFeeRate + creatorFeeRate <= MAX_COMBINED_FEE)`.

---

#### I-4: No Overflow Risk (INFO)

`amount * odds` with `MAX_ODDS = 100e18` and any realistic token amount (up to 1e30) produces at most 1e50, well within uint256 range (1.15e77).

---

### Module 8: External Call Safety

#### H-2: Fee-on-Transfer Tokens Break Internal Accounting (HIGH)

**Location:** `ChallengerMarketV2.sol:240`, `ChallengerFactoryV2.sol:311`

**Description:** Both `placeBet()` and `_createMarket()` record the nominal `amount` in state variables (`totalBets += amount`, `collateral = collateral_`) but the actual tokens received may be less if the token charges a transfer fee.

```solidity
// Records nominal amount
_bets[msg.sender] += amount;
totalBets += amount;
// Actual received = amount - fee
_token.safeTransferFrom(msg.sender, address(this), amount);
```

**Impact:** `totalBets` and `collateral` are inflated relative to actual token balance. Claims and refunds will fail for later users when the contract lacks sufficient tokens.

**Recommendation:**
- (a) Only whitelist known non-fee-on-transfer tokens (current approach via `allowedTokens`), AND
- (b) Add documentation that fee-on-transfer tokens are not supported, OR
- (c) Use balance-before/after pattern: `uint256 before = token.balanceOf(this); transfer(); uint256 received = token.balanceOf(this) - before;`

---

#### M-7: Rebasing Tokens Break Internal Accounting (MEDIUM)

**Location:** Same as H-2

**Description:** Rebasing tokens (e.g., stETH, AMPL) change balances without transfers. If the token rebases down, the contract's actual balance drops below its recorded obligations. If it rebases up, excess tokens are permanently locked.

**Impact:** Accounting desynchronization leading to failed claims or locked surplus.

**Recommendation:** Document explicitly that rebasing tokens are not supported. Whitelist only stable, non-rebasing tokens.

---

### Module 9: Signature & Replay Analysis

#### I-6: No Signature Functions Found (INFO)

No `ecrecover`, `ECDSA`, `EIP-712`, `permit`, or signature verification in either contract. All authorization uses `msg.sender` checks (`onlyFactory`, `onlyResolver`, `onlyOwner`). No replay attack surface.

---

### Module 10: DoS & Griefing Analysis

#### M-8: `getMarkets()` Unbounded Array — OOG Risk (MEDIUM)

**Location:** `ChallengerFactoryV2.sol:245-247`

**Description:** `getMarkets()` returns the entire `markets[]` array. As the protocol scales, this array grows unboundedly. At ~10,000+ markets, the function will exceed block gas limits for `eth_call` and revert with out-of-gas.

**Impact:** Off-chain services relying on `getMarkets()` will break. The paginated `getMarketsPaginated()` exists but callers must know to use it.

**Recommendation:** Deprecate `getMarkets()` or add a length cap. Direct callers to `getMarketsPaginated()`.

---

#### L-1: Resolver Can Indefinitely Stall Market (LOW)

**Location:** `ChallengerFactoryV2.sol:163-198`

**Description:** Once a market's `endTime` passes (or if `endTime = 0`, at any point), only a resolver can call `resolveMarket()`. If no resolver acts, the market remains in `Open` state indefinitely. Users cannot withdraw bets — `refund()` requires `Cancelled` or `Rejected` state.

There is no escape hatch allowing the creator or bettors to cancel/recover funds after a prolonged inactivity period.

**Impact:** User funds locked until a resolver acts. Benign neglect has the same effect as malicious intent.

**Recommendation:** Add a time-based escape hatch (e.g., if no resolution after 30 days past `endTime`, anyone can cancel the market).

---

#### L-2: Any 1-Wei Bettor Can Force Dispute (LOW)

**Location:** `ChallengerMarketV2.sol:275-283`

**Description:** `dispute()` requires `_bets[msg.sender] > 0`. An attacker can place a 1-wei bet during the open period, then dispute any resolution within the 4-hour window. The cost of attack is 1 wei + gas.

**Impact:** Griefing — forces market into `Disputed` state, potentially delaying payouts (if timelock is nonzero). With `PAYOUT_TIMELOCK = 0`, impact is minimal since admin can still immediately approve.

**Recommendation:** Add a minimum bet threshold for dispute eligibility, or require a dispute bond.

---

## Quick-Fix Checklist

### Critical Path (Before Mainnet)

- [ ] **H-1**: Prevent creator from betting on own market OR combine creator+bettor payouts in `getClaimableAmount()`
- [ ] **H-2**: Document fee-on-transfer token exclusion; validate in `setAllowedToken` or use balance-check pattern
- [ ] **H-3**: Add `onlyFactory` to `dispute()` and create `disputeMarket()` on factory, OR document as intentional
- [ ] **M-1**: Set `PAYOUT_TIMELOCK >= 4 hours` (ideally 24 hours) before mainnet
- [ ] **M-2**: Use multi-sig for resolver operations; separate resolve and approve roles
- [ ] **M-5**: Add timelock to beacon upgrades; use multi-sig as factory owner

### Recommended Improvements

- [ ] **M-3/M-4**: Align fee calculation (aggregate vs per-user) to prevent rounding dust lockup
- [ ] **M-6**: Enforce non-zero `endTime` or add bet cutoff period before resolution
- [ ] **M-7**: Document rebasing token exclusion
- [ ] **M-8**: Deprecate `getMarkets()` unbounded view function
- [ ] **L-1**: Add time-based escape hatch for stalled markets
- [ ] **L-2**: Add minimum bet threshold for dispute eligibility
- [ ] **L-3**: Switch to `ReentrancyGuardUpgradeable`

### Low Priority

- [ ] **L-4**: Add minimum bet amount validation
- [ ] **L-5**: Add explicit combined fee rate check or documentation

---

## Methodology

This audit used the QuillShield 10-module analysis framework:

| Module | Status | Key Finding |
|--------|--------|-------------|
| 1. Behavioral State Analysis | Complete | H-1, M-2 |
| 2. Semantic Guard Analysis | Complete | H-3 |
| 3. State Invariant Detection | Complete | M-1, M-3 |
| 4. Reentrancy Pattern Analysis | Complete | All clear (CEI compliant) |
| 5. Oracle & Flash Loan Analysis | Complete | M-6 (front-running) |
| 6. Proxy & Upgrade Safety | Complete | M-5, L-3 |
| 7. Input & Arithmetic Safety | Complete | M-4, L-4, L-5 |
| 8. External Call Safety | Complete | H-2, M-7 |
| 9. Signature & Replay Analysis | Complete | No findings (signature-free) |
| 10. DoS & Griefing Analysis | Complete | M-8, L-1, L-2 |

---

## Next Steps

1. **Address all HIGH findings** before any mainnet deployment
2. **Implement MEDIUM recommendations** (especially M-1 timelock and M-5 beacon safety) in the next contract upgrade
3. **Consider LOW findings** for future protocol iterations
4. **External professional audit** recommended before mainnet launch with real funds
