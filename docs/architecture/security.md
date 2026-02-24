# Security Model

## Access Control

### Factory-Level Roles

| Role | Who | Permissions |
|------|-----|-------------|
| **Owner** | Deployer EOA | Upgrade factory/beacon, manage resolvers, set fees, whitelist tokens |
| **Resolver** | Admin addresses (mapping) | Resolve markets, approve/reject payouts, cancel markets |

The factory uses OpenZeppelin's `OwnableUpgradeable` for ownership. Resolvers are stored in a `mapping(address => bool)`.

### Market-Level Access

| Action | Who Can Call |
|--------|-------------|
| `placeBet` | Any user (when Open, within time window) |
| `resolve` | Factory only (called via `resolveMarket`) |
| `approvePayout` | Factory only (called via `approvePayout`) |
| `rejectPayout` | Factory only (called via `rejectPayout`) |
| `cancel` | Factory only (called via `cancelMarket`) |
| `claim` | Any user with claimable amount |
| `refund` | Any user with refundable amount |
| `withdrawPlatformFees` | Fee recipient, factory owner, or factory resolvers |
| `withdrawCreatorFees` | Market creator only |
| `dispute` | Any bettor (during dispute window) |

### Fee Withdrawal Authorization

Platform fee withdrawal uses a layered authorization check:

```solidity
if (msg.sender == feeRecipient) {
    recipient = feeRecipient;
} else {
    // Check factory owner
    (bool okOwner, bytes memory ownerData) = factory.staticcall("owner()");
    bool isOwner = okOwner && abi.decode(ownerData) == msg.sender;

    if (!isOwner) {
        // Check factory resolver
        (bool okResolver, bytes memory resolverData) = factory.staticcall(
            "resolvers(address)", msg.sender
        );
        if (!okResolver || !abi.decode(resolverData)) revert Unauthorized();
    }

    // Route fees to factory's current feeRecipient
    recipient = factory.feeRecipient();
}
```

This ensures:
1. The original fee recipient can always withdraw their own fees
2. The factory owner can withdraw on behalf (fees go to current feeRecipient)
3. Authorized resolvers (admins) can withdraw on behalf (fees go to current feeRecipient)

## Reentrancy Protection

All state-changing functions that transfer tokens use OpenZeppelin's `ReentrancyGuard`:
- `placeBet` — nonReentrant
- `claim` — nonReentrant
- `refund` — nonReentrant
- `withdrawPlatformFees` — nonReentrant
- `withdrawCreatorFees` — nonReentrant

Pattern: state changes happen BEFORE token transfers (checks-effects-interactions).

## Token Safety

All ERC-20 interactions use OpenZeppelin's `SafeERC20`:
- `safeTransferFrom` for deposits (placeBet, createMarket)
- `safeTransfer` for withdrawals (claim, refund, fee withdrawal)

This handles tokens that don't return booleans and reverts on failed transfers.

## State Machine

Markets follow a strict state machine that prevents invalid transitions:

```
         ┌──────────────────────────────────┐
         │                                  │
         ▼                                  │
       Open ──────────► Cancelled           │
         │                                  │
         ▼                                  │
    PendingApproval ──► Rejected            │
         │      │                           │
         │      ▼                           │
         │   Disputed ──► Rejected          │
         │      │                           │
         │      ▼                           │
         └──► Approved                      │
                                            │
       Resolved (legacy, pre-upgrade)  ─────┘
```

Each function validates the current state before proceeding:
- `placeBet` requires `Open`
- `resolve` requires `Open`
- `approvePayout` requires `PendingApproval` or `Disputed`
- `rejectPayout` requires `PendingApproval` or `Disputed`
- `claim` requires `Approved` or `Resolved` (legacy)
- `refund` requires `Cancelled` or `Rejected`

## Invariants

1. **Token conservation**: `totalPool == collateral + totalBets` at all times
2. **Payout conservation**: Total payouts + fees == total pool (no tokens left stranded)
3. **Single claim**: `hasClaimed[user]` prevents double-claiming
4. **Capacity enforcement**: `totalLiability <= collateral` — challengers can never win more than the collateral
5. **Odds bounds**: `1.01x <= odds <= 100x`

## Known Limitations

| Item | Status | Notes |
|------|--------|-------|
| Dispute mechanism | Deactivated | Contract supports it but frontend doesn't expose it |
| Payout timelock | Disabled | `PAYOUT_TIMELOCK = 0` — can be enabled for mainnet |
| Oracle integration | None | Resolution is manual by admin; no automated oracle feeds |
| Multi-token markets | Not supported | Each market uses a single ERC-20 token |
