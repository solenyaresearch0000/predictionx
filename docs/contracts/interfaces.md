# Interfaces

## IChallengerMarketV2

> **Source**: `contracts/src/interfaces/IChallengerMarketV2.sol`

The primary interface for interacting with FusionX markets. Defines the enums, events, errors, and function signatures used by `ChallengerMarketV2`.

### Enums

```solidity
enum State {
    Open,             // 0 - Accepting bets
    Resolved,         // 1 - LEGACY only
    Cancelled,        // 2 - Refunds available
    PendingApproval,  // 3 - Awaiting admin sign-off
    Approved,         // 4 - Claims open
    Disputed,         // 5 - Deactivated
    Rejected          // 6 - Refunds available
}

enum Outcome {
    None,             // Not yet resolved
    CreatorWins,      // Creator's statement was correct
    ChallengersWin    // Creator's statement was wrong
}
```

### Errors

| Error | When |
|-------|------|
| `MarketNotOpen()` | Trying to bet on a non-open market |
| `MarketNotApproved()` | Claiming before approval |
| `MarketNotCancelled()` | Refunding when not cancelled/rejected |
| `InvalidState()` | Invalid state transition |
| `InvalidAmount()` | Zero amount or zero fees |
| `ExceedsCapacity(uint256 maxBet)` | Bet exceeds remaining capacity |
| `NothingToClaim()` | No claimable amount or already claimed |
| `NothingToRefund()` | No refundable amount |
| `Unauthorized()` | Caller not authorized |
| `InvalidOdds()` | Odds outside [1.01x, 100x] range |
| `InvalidAddress()` | Zero address provided |
| `DisputeWindowClosed()` | Dispute after 4-hour window |
| `NotABettor()` | Non-bettor trying to dispute |
| `MarketNotStarted()` | Betting before startTime |
| `MarketEnded()` | Betting after endTime |
| `InvalidTime()` | Invalid startTime/endTime configuration |

---

## IChallengerMarket (V1 — Legacy)

> **Source**: `contracts/src/interfaces/IChallengerMarket.sol`

The original V1 interface. Kept for backward compatibility with pre-upgrade markets. Key differences from V2:

| Feature | V1 | V2 |
|---------|----|----|
| Betting sides | Yes + No (two-sided) | Challenge only (one-sided) |
| State machine | Open → Resolved → Settled | Open → PendingApproval → Approved |
| Approval flow | None (direct resolve) | Resolve → Approve/Reject |
| Fee withdrawal | Not separated | Separate platform + creator fees |
| Time windows | Not supported | startTime + endTime |
| Dispute mechanism | Not supported | Supported (deactivated) |
| Bet function | `placeBet(Side, uint256)` | `placeBet(uint256)` |

V1 markets still function through the beacon proxy — the V2 implementation handles both V1 storage layouts (via the `Resolved` legacy state) and V2 storage.
