# Admin Operations Guide

## Admin Roles

| Role | Address | Capabilities |
|------|---------|-------------|
| **Factory Owner** | Deployer EOA | Full control: upgrades, config, resolver management |
| **Resolver/Admin** | Added via `setResolver` | Resolve markets, approve/reject payouts, cancel markets, withdraw fees |

## Daily Operations

### Resolving a Market

When a market's betting period ends or the outcome is known:

1. Navigate to the market page (you'll see the **"Admin"** badge)
2. In the **"Resolve Market"** panel, click:
   - **"Creator Wins"** — if the creator's statement was correct
   - **"Challengers Win"** — if the creator's statement was wrong
3. The market enters `PendingApproval` state

### Approving a Payout

After resolution, review and approve:

1. The market shows an **"Admin Actions"** panel
2. Click **"Approve Payout"** to finalize
3. Winners can now claim their payouts

### Rejecting a Payout

If a resolution was incorrect:

1. Click **"Reject Payout"** in the admin panel
2. Enter the reason for rejection
3. All participants can claim full refunds

Rejection has **no timelock** — admins can act immediately to protect users.

### Cancelling a Market

To cancel an open market (refund all participants):

1. Navigate to the market (must be in `Open` state)
2. Click **"Cancel Market (refund all)"** in the resolve panel

### Withdrawing Platform Fees

Platform fees accumulate on each market after resolution. To withdraw:

1. Navigate to an approved/resolved market with uncollected fees
2. Scroll to the **"Uncollected Fees"** section in the sidebar
3. Click **"Withdraw Platform Fees"**
4. Fees are sent to the factory's current `feeRecipient` address

**Who can withdraw**: fee recipient, factory owner, or any resolver/admin.

## CLI Operations

### Using cast (Foundry)

```bash
RPC="https://bsc-testnet-rpc.publicnode.com"
FACTORY="0x10C46e779712a9A3e974CeDf0885F28800E2C45B"

# Check if an address is a resolver
cast call $FACTORY "resolvers(address)(bool)" <ADDRESS> --rpc-url $RPC

# Add a resolver
cast send $FACTORY "setResolver(address,bool)" <ADDRESS> true \
  --rpc-url $RPC --keystore <KEYSTORE>

# Update fee recipient
cast send $FACTORY "setFeeRecipient(address)" <NEW_RECIPIENT> \
  --rpc-url $RPC --keystore <KEYSTORE>

# Check platform fee rate
cast call $FACTORY "platformFeeRate()(uint256)" --rpc-url $RPC
# Returns in WAD: 50000000000000000 = 5%

# Whitelist a new token
cast send $FACTORY "setAllowedToken(address,bool)" <TOKEN> true \
  --rpc-url $RPC --keystore <KEYSTORE>

# Withdraw platform fees from a specific market (via direct call)
cast send <MARKET> "withdrawPlatformFees()" \
  --rpc-url $RPC --keystore <KEYSTORE>
```

### Batch Fee Withdrawal

To withdraw fees from all markets with uncollected fees:

```bash
#!/bin/bash
RPC="https://bsc-testnet-rpc.publicnode.com"
FACTORY="0x10C46e779712a9A3e974CeDf0885F28800E2C45B"
COUNT=$(cast call $FACTORY "getMarketsCount()(uint256)" --rpc-url $RPC)

for i in $(seq 0 $((COUNT - 1))); do
  MARKET=$(cast call $FACTORY "markets(uint256)(address)" $i --rpc-url $RPC)
  FEES=$(cast call $MARKET "accumulatedPlatformFees()(uint256)" --rpc-url $RPC)
  STATE=$(cast call $MARKET "state()(uint8)" --rpc-url $RPC)

  # Only withdraw from Approved (4) or Resolved (1) markets with fees
  if [ "$FEES" != "0" ] && ([ "$STATE" = "4" ] || [ "$STATE" = "1" ]); then
    echo "Withdrawing from $MARKET (fees: $FEES)"
    cast send $MARKET "withdrawPlatformFees()" \
      --rpc-url $RPC --keystore <KEYSTORE> --legacy
  fi
done
```

## Upgrade Operations

### Upgrading Market Implementation

```bash
# 1. Deploy new implementation
forge create src/ChallengerMarketV2.sol:ChallengerMarketV2 \
  --rpc-url $RPC --keystore <KEYSTORE> --broadcast --legacy

# 2. Note the "Deployed to" address from output

# 3. Upgrade beacon
cast send $FACTORY "upgradeMarketImplementation(address)" <NEW_IMPL> \
  --rpc-url $RPC --keystore <KEYSTORE> --legacy

# 4. Verify
cast call $FACTORY "getMarketImplementation()(address)" --rpc-url $RPC
```

**Important**: Only the factory **owner** can upgrade. Resolvers cannot.

### Registry Updates

If the factory or tokens are redeployed:

```bash
REGISTRY="<REGISTRY_ADDRESS>"

# Update factory address in registry
cast send $REGISTRY "update(string,address)" "ChallengerFactoryV2" <NEW_FACTORY> \
  --rpc-url $RPC --keystore <KEYSTORE>
```
