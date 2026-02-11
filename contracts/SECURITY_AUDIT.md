# Security Audit Report: FusionX Challenger Mode

## Executive Summary

- **Audit Date**: 2026-02-04
- **Auditor**: Claude Security Audit (Automated)
- **Scope**:
  - `contracts/src/ChallengerMarket.sol`
  - `contracts/src/ChallengerFactory.sol`
  - `contracts/src/interfaces/IChallengerMarket.sol`
- **Solidity Version**: ^0.8.24
- **Findings Summary**:
  - Critical: 0
  - High: 0
  - Medium: 2 (RESOLVED)
  - Low: 4
  - Informational: 3

## Overall Assessment

The FusionX Challenger Mode contracts demonstrate good security practices overall. The codebase uses OpenZeppelin's security primitives (ReentrancyGuard, SafeERC20, Ownable), follows the Checks-Effects-Interactions pattern, and has proper access control mechanisms. No critical or high-severity vulnerabilities were found.

---

## Findings

### MEDIUM-01: Unvalidated Market Address in Factory Resolution

**Location**: `ChallengerFactory.sol:132-144`

**Description**:
The `resolveMarket()` and `cancelMarket()` functions accept any market address without verifying it was created by this factory. An attacker could pass any contract implementing `IChallengerMarket` interface.

```solidity
function resolveMarket(
    address market,
    IChallengerMarket.Outcome outcome
) external onlyResolver {
    // No validation that 'market' was created by this factory
    IChallengerMarket(market).resolve(outcome);
    emit MarketResolved(market, outcome);
}
```

**Impact**:
- Resolvers could accidentally resolve markets from other factories
- Emits misleading events for non-factory markets
- Risk is limited since only authorized resolvers can call these functions

**Recommendation**:
```solidity
mapping(address => bool) public isMarket;

function createMarket(...) external nonReentrant returns (address market) {
    // ... creation logic ...
    isMarket[market] = true;
    // ...
}

function resolveMarket(address market, ...) external onlyResolver {
    require(isMarket[market], "Market not created by factory");
    // ...
}
```

**Status**: RESOLVED - `isMarket` mapping added and checked in `resolveMarket()` and `cancelMarket()`

---

### MEDIUM-02: Missing Zero Address Validation in ChallengerMarket Constructor

**Location**: `ChallengerMarket.sol:98-120`

**Description**:
The constructor does not validate that `_creator`, `_token`, and `_feeRecipient` are non-zero addresses. While the factory validates the token via whitelist, a malicious or misconfigured factory could pass zero addresses.

```solidity
constructor(
    address _creator,      // Not validated
    address _token,        // Not validated
    string memory _statement,
    uint256 _collateral,
    uint256 _odds,
    uint256 _platformFeeRate,
    address _feeRecipient  // Not validated
) {
    // Only validates odds and collateral
    if (_odds < MIN_ODDS || _odds > MAX_ODDS) revert InvalidOdds();
    if (_collateral == 0) revert InvalidAmount();

    creator = _creator;
    token = IERC20(_token);
    // ...
}
```

**Impact**:
- Zero address for `_creator` would lock creator's collateral share permanently
- Zero address for `_token` would cause token transfers to fail (benign)
- Zero address for `_feeRecipient` would cause fee withdrawal to fail

**Recommendation**:
```solidity
constructor(...) {
    if (_creator == address(0)) revert InvalidAddress();
    if (_token == address(0)) revert InvalidAddress();
    if (_feeRecipient == address(0)) revert InvalidAddress();
    // ... existing validation ...
}
```

**Status**: RESOLVED - Zero address checks added for `_creator`, `_token`, and `_feeRecipient` in constructor

---

### LOW-01: Missing Event in withdrawFees Function

**Location**: `ChallengerMarket.sol:314-323`

**Description**:
The `withdrawFees()` function does not emit an event when fees are withdrawn, making it difficult to track fee withdrawals off-chain.

```solidity
function withdrawFees() external nonReentrant {
    if (msg.sender != feeRecipient) revert Unauthorized();
    if (state != State.Resolved) revert MarketNotResolved();

    uint256 fees = accumulatedFees;
    if (fees == 0) revert InvalidAmount();

    accumulatedFees = 0;
    token.safeTransfer(feeRecipient, fees);
    // No event emitted
}
```

**Recommendation**:
```solidity
event FeesWithdrawn(address indexed recipient, uint256 amount);

function withdrawFees() external nonReentrant {
    // ... checks ...
    emit FeesWithdrawn(feeRecipient, fees);
    token.safeTransfer(feeRecipient, fees);
}
```

**Status**: Open

---

### LOW-02: Potential Rounding Dust Left in Contract

**Location**: `ChallengerMarket.sol:329-373`

**Description**:
Due to integer division rounding, small amounts of tokens (dust) may be left unclaimed in the contract after all participants claim their payouts.

```solidity
function _calculatePlatformFee() internal view returns (uint256) {
    if (outcome == Outcome.No) {
        uint256 grossPayout = maxNoPayout();
        uint256 profit = grossPayout - totalNoBets;
        return (profit * platformFeeRate) / WAD;  // Rounds down
    } else {
        return (totalNoBets * platformFeeRate) / WAD;  // Rounds down
    }
}
```

**Impact**: Minor - small amounts (wei-level) may be permanently locked

**Recommendation**: Consider adding a sweep function for dust, or document this as expected behavior.

**Status**: Open

---

### LOW-03: No Timelock on Admin Functions

**Location**: `ChallengerFactory.sol:152-181`

**Description**:
Admin functions (`setResolver`, `setFeeRecipient`, `setFeeRate`, `setAllowedToken`) apply changes immediately without a timelock. While fee rate is locked per-market at creation time, resolver changes take effect immediately.

**Impact**:
- A compromised admin key could make immediate malicious changes
- Users have no time to react to admin changes

**Recommendation**: Consider implementing a timelock for sensitive admin functions, especially `setResolver`.

**Status**: Open

---

### LOW-04: getMarkets() May Run Out of Gas

**Location**: `ChallengerFactory.sol:191-193`

**Description**:
The `getMarkets()` function returns the entire markets array. If many markets are created, this could exceed the block gas limit.

```solidity
function getMarkets() external view returns (address[] memory) {
    return markets;  // Could be very large
}
```

**Impact**: Limited - pagination is available via `getMarketsPaginated()`

**Recommendation**: Consider deprecating `getMarkets()` in favor of pagination, or add a warning in documentation.

**Status**: Open

---

### INFO-01: Consider Ownable2Step for Factory

**Location**: `ChallengerFactory.sol:15`

**Description**:
The factory uses OpenZeppelin's `Ownable` which allows single-step ownership transfer. `Ownable2Step` provides safer two-step transfer requiring the new owner to accept.

**Recommendation**:
```solidity
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

contract ChallengerFactory is Ownable2Step, ReentrancyGuard {
```

**Status**: Open

---

### INFO-02: Markets Have No Expiration

**Location**: `ChallengerMarket.sol`

**Description**:
Markets have no built-in deadline or expiration mechanism. Markets remain open indefinitely until manually resolved or cancelled by a resolver.

**Impact**: This appears to be intentional design. Resolvers must ensure timely resolution.

**Recommendation**: Document this behavior clearly. Consider adding optional deadline parameter if needed for specific use cases.

**Status**: Open

---

### INFO-03: Fixed-Point Math Precision

**Location**: `ChallengerMarket.sol:155-159, 193-196`

**Description**:
The contract uses WAD (1e18) fixed-point math which is standard practice. Division operations round down, which is correct for this use case (protocol-favorable rounding).

```solidity
uint256 currentLiability = (totalNoBets * odds) / WAD;  // Rounds down
```

**Impact**: Documented behavior, not a bug.

**Status**: Open

---

## Security Patterns Assessment

### Positive Findings

| Pattern | Status | Notes |
|---------|--------|-------|
| ReentrancyGuard | ✅ | All state-changing external functions protected |
| SafeERC20 | ✅ | Used for all token transfers |
| CEI Pattern | ✅ | Consistently followed |
| Access Control | ✅ | Proper modifiers on all admin functions |
| Input Validation | ✅ | Adequate validation (with noted exceptions) |
| Custom Errors | ✅ | Gas-efficient error handling |
| Event Emission | ⚠️ | Missing in withdrawFees() |
| State Machine | ✅ | Proper state transitions with modifiers |

### Vulnerability Class Assessment

| Vulnerability | Status | Notes |
|---------------|--------|-------|
| Reentrancy | ✅ Safe | nonReentrant + CEI pattern |
| Access Control | ✅ Safe | Proper role separation |
| Integer Overflow | ✅ Safe | Solidity 0.8.24 built-in checks |
| Oracle Manipulation | N/A | No oracle dependency |
| Flash Loan Attacks | ✅ Safe | Fixed odds, no price dependency |
| Front-Running | ⚠️ Low Risk | No slippage, but fixed odds mitigate |
| DoS | ⚠️ Low Risk | Pagination available |
| Logic Errors | ✅ Safe | Validated via Monte Carlo simulation |

---

## Appendix A: Test Coverage Recommendations

The following additional test scenarios are recommended:

1. **Edge Cases**:
   - Creator is also a bettor (both YES and NO)
   - Very small bets (wei-level) to test rounding
   - Maximum collateral with minimum odds
   - Resolution with zero bettors

2. **Access Control Tests**:
   - Unauthorized resolver attempts resolution
   - Non-feeRecipient attempts fee withdrawal
   - Double-claim attempts

3. **State Transitions**:
   - Bet after resolution (should fail)
   - Cancel after resolution (should fail)
   - Refund when not cancelled (should fail)

4. **Attack Simulations**:
   - Reentrancy attempt in claim()
   - Malicious token behavior (if non-whitelisted tokens allowed)

---

## Appendix B: Gas Optimization Suggestions

1. **ChallengerMarket.sol:177-212**: `getClaimableAmount()` could cache `totalPool()` and `maxNoPayout()` to avoid repeated calculation
2. **ChallengerFactory.sol:214-216**: Loop could use `unchecked` for index increment (safe since bounded)

---

## Conclusion

The FusionX Challenger Mode contracts are well-designed with strong security fundamentals. The identified issues are mostly low-severity best practice improvements. The two medium findings should be addressed before mainnet deployment:

1. Add market validation in Factory resolution functions
2. Add zero address validation in Market constructor

The contract logic has been validated through Monte Carlo simulation and comprehensive tests, providing confidence in the settlement mathematics.

**Risk Assessment**: LOW

**Status Update (2026-02-05)**: Both MEDIUM findings have been addressed:
- MEDIUM-01: `isMarket` mapping validation added to `resolveMarket()` and `cancelMarket()`
- MEDIUM-02: Zero address validation added to ChallengerMarket constructor

**Recommendation**: Ready for testnet deployment. Consider addressing LOW findings before mainnet.
