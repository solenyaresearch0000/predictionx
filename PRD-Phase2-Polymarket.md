# PRD: Phase 2 - Polymarket Model (Binary Outcomes + CLOB)

**Product:** FusionX Prediction Market Platform
**Phase:** Polymarket Model (Month 6)
**Owner:** Product Manager + DeFi Engineer
**Status:** Todo
**Priority:** P1 (Growth Critical)
**Target Date:** June 30, 2026
**Dependencies:** Phase 1 Open Beta complete + PMF validated

**Architecture:** CLOB-only (Central Limit Order Book) - **NO AMM, NO LP pools**

---

## Problem Statement

**Current Limitation:** ChallengerMode is creator-driven (one creator vs many challengers). This limits market types and excludes peer-to-peer prediction market users.

**User Pain:**
- **Power Users:** Want to trade YES/NO shares like Polymarket (price = probability)
- **Market Makers:** Want to provide liquidity via limit orders and earn bid-ask spread
- **Traders:** Want better price discovery through order books (not just fixed odds)

**Business Impact:**
- Missing a large user segment (Polymarket has 100K+ MAU)
- Can't compete with Polymarket, Azuro on binary outcome markets
- Limited to niche esports predictions (good wedge, but need broader TAM)

---

## Success Criteria

### Phase 2 Success Metrics (End of Month 6)
- [ ] 200 active curators (↑ 4x from Phase 1)
- [ ] 8,000 total bettors (↑ 4x from Phase 1)
- [ ] $200,000 TVL (↑ 4x from Phase 1)
- [ ] Order book depth ≥$5K on top 10 markets (bid + ask combined)
- [ ] <5% failed trade rate (order matching success)
- [ ] ≥20 active market makers (placing limit orders on both sides)
- [ ] Avg bid-ask spread <2% on top markets

### Exit Criteria to Phase 3
- Polymarket model generates >30% of total volume (proves demand)
- Order book latency <500ms (p95)
- Zero smart contract exploits
- Unit economics positive (fees > infrastructure costs)

---

## User Stories

### As a Prediction Market Trader
- I want to buy YES shares at current best ask price so that I profit if outcome is YES
- I want to place limit orders (buy YES at $0.45) so that I get better prices
- I want to see order book depth so that I know liquidity before trading
- I want to sell my shares before resolution so that I can exit early

### As a Market Maker
- I want to place limit orders on both bid and ask sides so that I earn bid-ask spread
- I want API access to place/cancel orders programmatically
- I want low latency order matching so that I can arbitrage efficiently
- I want fee rebates for providing liquidity (maker rebates)

### As a Curator (Existing)
- I want to create Polymarket-style markets so that I attract more sophisticated traders
- I want to choose between ChallengerMode OR Polymarket model so that I pick the right format

---

## Technical Specification

### 1. Binary Outcome Markets (Smart Contracts)

**Market Structure:**
- **YES shares** and **NO shares** (ERC20 tokens)
- 1 YES + 1 NO = $1 (always)
- Price = implied probability (e.g., YES at $0.65 = 65% chance)

**Smart Contract: `BinaryMarket.sol`**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title BinaryMarket
/// @notice Binary outcome market with YES/NO shares
/// @dev YES + NO = 1 collateral token (e.g., $1 USDT)
/// @dev CLOB-only: No AMM, pure order book matching
contract BinaryMarket {
    using SafeERC20 for IERC20;

    // Share tokens
    YesToken public yesToken;
    NoToken public noToken;

    // Collateral token (USDT, USDC, etc.)
    IERC20 public collateral;

    // Market metadata
    string public question;
    address public oracle; // Curator or admin who resolves
    uint256 public resolutionTimestamp;

    enum Outcome { Unresolved, Yes, No, Invalid }
    Outcome public outcome;

    // Fee structure
    uint256 public constant TAKER_FEE_BPS = 20; // 0.2% taker fee
    uint256 public constant MAKER_REBATE_BPS = 10; // 0.1% maker rebate (50% of taker fee)

    /// @notice Mint YES and NO shares by depositing collateral
    /// @dev Mints equal amounts of YES and NO (1:1 with collateral)
    /// @param amount Amount of collateral to deposit
    function mint(uint256 amount) external {
        collateral.safeTransferFrom(msg.sender, address(this), amount);
        yesToken.mint(msg.sender, amount);
        noToken.mint(msg.sender, amount);
        emit SharesMinted(msg.sender, amount);
    }

    /// @notice Burn YES and NO shares to redeem collateral
    /// @dev Burns equal amounts, returns collateral
    /// @param amount Amount of shares to burn
    function burn(uint256 amount) external {
        yesToken.burn(msg.sender, amount);
        noToken.burn(msg.sender, amount);
        collateral.safeTransfer(msg.sender, amount);
        emit SharesBurned(msg.sender, amount);
    }

    /// @notice Execute matched order (called by relayer)
    /// @dev Transfers shares between maker and taker
    /// @param maker Address of limit order placer
    /// @param taker Address of market order placer
    /// @param buyYes True if buying YES, false if buying NO
    /// @param size Number of shares to trade
    /// @param price Price in basis points (6000 = $0.60)
    function executeOrder(
        address maker,
        address taker,
        bool buyYes,
        uint256 size,
        uint256 price
    ) external onlyRelayer {
        require(outcome == Outcome.Unresolved, "Market resolved");

        // Calculate amounts
        uint256 takerCost = (size * price) / 10000;
        uint256 takerFee = (takerCost * TAKER_FEE_BPS) / 10000;
        uint256 makerRebate = (takerCost * MAKER_REBATE_BPS) / 10000;

        if (buyYes) {
            // Taker buys YES from maker
            yesToken.transferFrom(maker, taker, size);
            collateral.transferFrom(taker, maker, takerCost - takerFee + makerRebate);
            collateral.transferFrom(taker, feeRecipient, takerFee - makerRebate);
        } else {
            // Taker buys NO from maker
            noToken.transferFrom(maker, taker, size);
            collateral.transferFrom(taker, maker, takerCost - takerFee + makerRebate);
            collateral.transferFrom(taker, feeRecipient, takerFee - makerRebate);
        }

        emit OrderExecuted(maker, taker, buyYes, size, price);
    }

    /// @notice Resolve market
    /// @dev Only oracle can resolve
    function resolve(Outcome _outcome) external onlyOracle {
        require(block.timestamp >= resolutionTimestamp, "Too early");
        require(outcome == Outcome.Unresolved, "Already resolved");
        outcome = _outcome;
        emit MarketResolved(_outcome);
    }

    /// @notice Redeem winning shares
    /// @dev Burns winning shares, returns collateral
    function redeem(uint256 amount) external {
        require(outcome != Outcome.Unresolved, "Not resolved");

        if (outcome == Outcome.Yes) {
            yesToken.burn(msg.sender, amount);
            collateral.safeTransfer(msg.sender, amount);
        } else if (outcome == Outcome.No) {
            noToken.burn(msg.sender, amount);
            collateral.safeTransfer(msg.sender, amount);
        } else {
            // Invalid outcome: refund both YES and NO equally (0.5 each)
            // Users can redeem either share for 0.5 collateral
            revert("Invalid outcome - use refund()");
        }

        emit SharesRedeemed(msg.sender, amount);
    }
}
```

**Key Design Decisions:**
1. **Mint/Burn Pattern:** Users mint YES+NO shares by depositing collateral (always 1:1)
2. **NO AMM:** Pure order book matching (off-chain), settlement on-chain
3. **Fee Structure:** 0.2% taker fee, 0.1% maker rebate (incentivizes market makers)
4. **Share Tokens:** YES and NO are standard ERC20 tokens (can be held, transferred, traded)

---

### 2. Central Limit Order Book (Off-Chain Matching)

**Architecture: Pure CLOB (Like Polymarket)**

```
┌─────────────────────────────────────────┐
│ User wants to buy YES at $0.60          │
└────────────┬────────────────────────────┘
             │
             v
┌─────────────────────────────────────────┐
│ 1. Submit order to backend (off-chain)  │
│    - Limit order: Buy YES at $0.60      │
│    - Market order: Buy YES at best ask  │
└────────────┬────────────────────────────┘
             │
             v
┌─────────────────────────────────────────┐
│ 2. Order Book Matching Engine (Redis)   │
│    - Check for matching sell orders     │
│    - If match: Execute immediately       │
│    - If no match: Add to order book     │
└────────────┬────────────────────────────┘
             │
             v
        ┌────┴────┐
        │ Match?  │
        └────┬────┘
             │
    ┌────────┴────────┐
    │ YES             │ NO
    v                 v
┌─────────────┐   ┌─────────────┐
│ Execute     │   │ Add to      │
│ on-chain    │   │ Order Book  │
│ (relayer)   │   │ (wait)      │
└─────────────┘   └─────────────┘
```

**Backend Order Book Service:**

```typescript
// Order Book Manager (Redis-backed)
interface Order {
  id: string;
  user: string;
  side: 'buy' | 'sell';
  token: 'YES' | 'NO';
  price: number; // 0.01 to 0.99 (e.g., 0.60 = $0.60)
  size: number; // Number of shares
  timestamp: number;
  type: 'limit' | 'market';
}

class OrderBookService {
  private redis: Redis;

  // Place order (off-chain)
  async placeOrder(order: Order): Promise<string> {
    // Validate
    if (order.price < 0.01 || order.price > 0.99) {
      throw new Error('Invalid price');
    }

    if (order.type === 'market') {
      // Market order: match immediately at best available price
      await this.executeMarketOrder(order);
    } else {
      // Limit order: try to match, or add to book
      const matched = await this.matchLimitOrder(order);
      if (!matched) {
        // Add to order book (sorted by price)
        const key = `orderbook:${marketId}:${order.side}:${order.token}`;
        await this.redis.zadd(key, order.price, JSON.stringify(order));
      }
    }

    return order.id;
  }

  // Match limit order against existing orders
  async matchLimitOrder(order: Order): Promise<boolean> {
    const bestCounterOrder = await this.getBestCounterOrder(marketId, order);

    if (bestCounterOrder && this.canMatch(order, bestCounterOrder)) {
      await this.executeMatch(order, bestCounterOrder);
      return true;
    }

    return false;
  }

  // Execute matched trade on-chain via relayer
  async executeMatch(order1: Order, order2: Order): Promise<void> {
    const [maker, taker] = order1.timestamp < order2.timestamp
      ? [order1, order2]
      : [order2, order1];

    const matchedSize = Math.min(maker.size, taker.size);

    // Call smart contract via relayer
    const tx = await binaryMarket.executeOrder(
      maker.user,
      taker.user,
      maker.token === 'YES',
      matchedSize,
      maker.price * 10000 // Convert to basis points
    );

    await relayer.submit(tx);

    // Update order book (remove or reduce order sizes)
    await this.updateOrders(maker, taker, matchedSize);
  }

  // Cancel order
  async cancelOrder(orderId: string, userId: string): Promise<void> {
    const order = await this.getOrder(orderId);
    if (order.user !== userId) {
      throw new Error('Unauthorized');
    }

    // Remove from order book
    const key = `orderbook:${marketId}:${order.side}:${order.token}`;
    await this.redis.zrem(key, JSON.stringify(order));

    emit('OrderCancelled', { orderId, userId });
  }
}
```

**Why Off-Chain Order Book?**
- ✅ **Lower Gas Costs:** Only settlement on-chain (not every order placement)
- ✅ **Faster UX:** <500ms order matching vs 3-second block time
- ✅ **Easier to Iterate:** Can update matching algorithm without contract changes
- ⚠️ **Centralization Risk:** Relayer can censor orders (mitigate: run multiple relayers)

---

### 3. Market Maker Incentives (No LP Tokens)

**How Market Makers Earn:**
- **Bid-Ask Spread:** Buy YES at $0.60, sell at $0.62 → $0.02 profit per share
- **Maker Rebate:** Get 0.1% rebate on matched limit orders (50% of taker fee)

**Incentive Program:**
```
Leaderboard:
Top Market Makers (by volume):
1. @market_maker_pro - $500K volume - 100% maker rebate (promotion)
2. @liquidity_king - $300K volume - 75% maker rebate
3. @spread_master - $150K volume - 50% maker rebate (default)
```

**Market Maker Dashboard:**
```
Your Stats (Last 30 Days):
• Total Volume: $250K
• Maker Rebates Earned: $125 (0.1% * $250K * 50%)
• Avg Spread: 1.8% (excellent)
• Filled Orders: 1,250 / 1,300 (96% fill rate)

Incentive Tier: Silver (50% maker rebate)
Next Tier: Gold (75% rebate at $300K volume)
```

**Why No LP Tokens?**
- **Simpler:** No complex LP token contracts, no impermanent loss
- **Industry Standard:** Polymarket uses this model, proven to work
- **Organic Liquidity:** Market makers provide liquidity for profit, not token rewards

---

### 4. Frontend UX

#### A. Market Type Selection (Curator)
```
Create Market:
☐ ChallengerMode (You vs Bettors)
☑ Binary Market (YES/NO trading, order book)

Selected: Binary Market

Question: "Will Bitcoin reach $100K by Dec 31, 2026?"

Resolution Date: [Dec 31, 2026 23:59 UTC]

Initial Liquidity (Optional):
Mint shares to seed order book:
Amount: [$1000 USDT] → Mints 1000 YES + 1000 NO

Then place initial orders:
Sell 500 YES @ $0.55 (bid side)
Sell 500 NO @ $0.46 (ask side)

[Create Market]
```

#### B. Trading Interface (Polymarket-Style)
```
┌─────────────────────────────────────────┐
│ Will Bitcoin reach $100K by Dec 31?     │
├─────────────────────────────────────────┤
│ YES                          NO          │
│ $0.62                        $0.38       │
│ [Buy] [Sell]                 [Buy] [Sell]│
├─────────────────────────────────────────┤
│ Order Book                               │
│ BIDS (Buy YES)    │  ASKS (Sell YES)     │
│ $0.61 - 500       │  $0.63 - 300         │
│ $0.60 - 1000      │  $0.64 - 800         │
│ $0.59 - 750       │  $0.65 - 1200        │
├─────────────────────────────────────────┤
│ Place Order:                             │
│ Type: [Limit Order ▼] [Market Order]    │
│ Side: [Buy YES ▼]                        │
│ Price: [$0.60   ] (if limit)             │
│ Size: [100 shares]                       │
│ Total Cost: $60 + $0.12 fee (0.2%)      │
│                                          │
│ [Place Order]                            │
└─────────────────────────────────────────┘
```

**Features:**
- Real-time order book (WebSocket updates)
- Limit orders + market orders
- Fee calculator (0.2% taker, -0.1% maker rebate)
- Order history (my active orders, filled orders)

#### C. Market Maker Dashboard
```
Your Market Making Stats:

Markets You're Providing Liquidity In:
1. "Bitcoin $100K?" - 500 YES @ $0.60 + 500 NO @ $0.41
   - Volume: $12K (last 7 days)
   - Rebates Earned: $6
   - Spread: 2.0%

2. "Will Liquid win IEM?" - 200 YES @ $0.55 + 200 NO @ $0.46
   - Volume: $3K
   - Rebates Earned: $1.50
   - Spread: 1.8%

Total Maker Rebates (30 days): $125
Your Tier: Silver (50% rebate)
```

---

## Implementation Phases

### Phase 2a: Binary Markets + Mint/Burn (Month 4-5)

**Scope:** Core binary market functionality (NO order book yet)

**Deliverables:**
- `BinaryMarket.sol` deployed
- YES/NO share tokens (ERC20)
- Mint/burn functions working
- Frontend: Users can mint shares manually

**Success:** Users can mint YES/NO shares by depositing USDT

**Timeline:** 3 weeks

---

### Phase 2b: CLOB + Order Matching (Month 5-6)

**Scope:** Build order book + matching engine

**Deliverables:**
- Backend order book service (Redis + matching engine)
- Relayer for on-chain settlement
- Frontend: Trading interface (order book, limit/market orders)
- `executeOrder()` function in smart contract

**Success:** Users can place orders, orders match, trades execute on-chain

**Timeline:** 5 weeks

---

### Phase 2c: Market Maker Incentives (Month 6)

**Scope:** Incentive program for market makers

**Deliverables:**
- Maker rebate system (0.1% rebate)
- Market maker leaderboard
- Market maker dashboard (stats, rebates earned)

**Success:** ≥20 active market makers providing liquidity

**Timeline:** 2 weeks

---

## Success Metrics (Detailed)

### Phase 2a (Binary Markets)
- 20 binary markets created
- 500 users mint shares
- $20K TVL (in YES/NO shares)

### Phase 2b (CLOB)
- 50% of trades via order book (vs manual mint/burn)
- Order book depth ≥$5K on top 10 markets
- <5% failed order rate
- Order matching latency <500ms (p95)

### Phase 2c (Market Makers)
- 20 active market makers
- Avg bid-ask spread <2%
- Market maker volume ≥30% of total volume

---

## Risks & Mitigations

### Risk 1: Low Order Book Liquidity
**Impact:** Orders don't match, thin markets, poor UX
**Probability:** High (60%)
**Mitigation:**
- Market maker incentive program (maker rebates, leaderboard)
- "House" market maker (FusionX seeds initial liquidity)
- Minimum market size requirement ($500 initial liquidity)

### Risk 2: Relayer Centralization
**Impact:** Single point of failure, censorship risk
**Probability:** Medium (30%)
**Mitigation:**
- Run 3 independent relayers (2/3 consensus required)
- Open-source relayer code (allow community to run)
- Phase 4: Fully decentralized order book (zkSync, StarkNet)

### Risk 3: Market Maker Manipulation
**Impact:** Wash trading, price manipulation, fake liquidity
**Probability:** Low (20%)
**Mitigation:**
- Monitor for suspicious patterns (same user on both sides)
- KYC for large market makers (>$100K volume)
- Ban manipulative market makers

### Risk 4: Order Book Spam
**Impact:** Fake orders clog order book, poor UX
**Probability:** Low (15%)
**Mitigation:**
- Minimum order size ($10)
- Rate limit (max 10 orders per minute per user)
- Require collateral deposit for limit orders

---

## Open Questions

1. **Relayer Architecture:** Single centralized OR multiple decentralized?
   - **Decision Needed By:** Apr 15
   - **Owner:** CTO + DeFi Engineer
   - **Recommendation:** Start with 1 centralized, add 2 more by Month 6

2. **Maker Rebate %:** 0.1% (50% of taker fee) OR 0.15% (75%)?
   - **Decision Needed By:** Apr 20
   - **Owner:** PM + CFO
   - **Recommendation:** 0.1% (standard industry rate)

3. **Minimum Market Size:** $500 OR $1,000 initial liquidity?
   - **Decision Needed By:** Apr 25
   - **Owner:** PM
   - **Recommendation:** $500 (lower barrier for curators)

4. **Order Book Data:** Store in Redis only OR also PostgreSQL?
   - **Decision Needed By:** Apr 15
   - **Owner:** CTO
   - **Recommendation:** Redis for real-time, PostgreSQL for history/analytics

---

## Timeline & Milestones

| Week | Milestone | Owner |
|------|-----------|-------|
| 1-3 (Apr 1-21) | Binary market contracts deployed + tested | SC Dev |
| 2-4 (Apr 8-28) | Mint/burn UI built | FE Team |
| 4-6 (Apr 22-May 12) | Order book service built (Redis) | BE Team |
| 6-8 (May 6-26) | Relayer + on-chain settlement | SC Dev + BE |
| 7-9 (May 13-30) | Trading interface UI | FE Team |
| 9-10 (May 27-Jun 16) | Market maker incentives + dashboard | BE + FE |
| 10 (Jun 17-30) | Testing, bug fixes, marketing push | Team |

**Target Launch:** June 30, 2026

---

**END OF PRD - PHASE 2 (CLOB-ONLY)**
