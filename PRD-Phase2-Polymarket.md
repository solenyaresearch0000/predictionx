# PRD: Phase 2 - Polymarket Model (Binary Outcomes + Order Book)

**Product:** FusionX Prediction Market Platform
**Phase:** Polymarket Model (Month 6)
**Owner:** Product Manager + DeFi Engineer
**Status:** Todo
**Priority:** P1 (Growth Critical)
**Target Date:** June 30, 2026
**Dependencies:** Phase 1 Open Beta complete + PMF validated

---

## Problem Statement

**Current Limitation:** ChallengerMode is creator-driven (one creator vs many challengers). This limits market types and excludes peer-to-peer prediction market users.

**User Pain:**
- **Power Users:** Want to trade YES/NO shares like Polymarket (price = probability)
- **Market Makers:** Want to provide liquidity and earn fees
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
- [ ] Order book depth ≥$5K on top 10 markets
- [ ] <5% failed trade rate (order matching success)
- [ ] Liquidity provider (LP) count: ≥20 active LPs
- [ ] LP APY: ≥15% (to attract liquidity)

### Exit Criteria to Phase 3
- Polymarket model generates >30% of total volume (proves demand)
- Order book latency <500ms (p95)
- Zero smart contract exploits
- Unit economics positive (fees > infrastructure costs)

---

## User Stories

### As a Prediction Market Trader
- I want to buy YES shares at current market price so that I profit if outcome is YES
- I want to place limit orders (buy YES at $0.45) so that I get better prices
- I want to see order book depth so that I know liquidity before trading
- I want to sell my shares before resolution so that I can exit early

### As a Liquidity Provider (LP)
- I want to provide liquidity to AMM pools so that I earn trading fees
- I want to see my LP APY so that I know if it's profitable
- I want to withdraw liquidity anytime so that I'm not locked in

### As a Curator (Existing)
- I want to create Polymarket-style markets so that I attract more bettors
- I want to choose between ChallengerMode OR Polymarket model so that I pick the right format

### As a Market Maker (Advanced)
- I want API access to place/cancel orders programmatically
- I want low latency order matching so that I can arbitrage efficiently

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
contract BinaryMarket {
    using SafeERC20 for IERC20;

    // Share tokens
    ERC20 public yesToken;
    ERC20 public noToken;

    // Collateral token (USDT, USDC, etc.)
    IERC20 public collateral;

    // Market metadata
    string public question;
    address public oracle; // Curator or admin who resolves
    uint256 public resolutionTimestamp;

    enum Outcome { Unresolved, Yes, No, Invalid }
    Outcome public outcome;

    // AMM state
    uint256 public yesReserve;
    uint256 public noReserve;
    uint256 public constant FEE_BPS = 20; // 0.2% fee

    /// @notice Mint YES and NO shares by depositing collateral
    /// @dev Mints equal amounts of YES and NO (1:1 with collateral)
    function mint(uint256 amount) external {
        collateral.safeTransferFrom(msg.sender, address(this), amount);
        yesToken.mint(msg.sender, amount);
        noToken.mint(msg.sender, amount);
    }

    /// @notice Burn YES and NO shares to redeem collateral
    /// @dev Burns equal amounts, returns collateral
    function burn(uint256 amount) external {
        yesToken.burn(msg.sender, amount);
        noToken.burn(msg.sender, amount);
        collateral.safeTransfer(msg.sender, amount);
    }

    /// @notice Swap YES for NO (or vice versa) via AMM
    /// @dev Uses constant product formula (x * y = k)
    function swap(
        bool buyYes,
        uint256 amountIn,
        uint256 minAmountOut
    ) external returns (uint256 amountOut) {
        // Calculate output using constant product formula
        uint256 amountInWithFee = amountIn * (10000 - FEE_BPS) / 10000;

        if (buyYes) {
            // Buy YES with NO shares
            amountOut = (yesReserve * amountInWithFee) / (noReserve + amountInWithFee);
            require(amountOut >= minAmountOut, "Slippage");

            noToken.burn(msg.sender, amountIn);
            yesToken.mint(msg.sender, amountOut);

            noReserve += amountIn;
            yesReserve -= amountOut;
        } else {
            // Buy NO with YES shares
            amountOut = (noReserve * amountInWithFee) / (yesReserve + amountInWithFee);
            require(amountOut >= minAmountOut, "Slippage");

            yesToken.burn(msg.sender, amountIn);
            noToken.mint(msg.sender, amountOut);

            yesReserve += amountIn;
            noReserve -= amountOut;
        }

        emit Swap(msg.sender, buyYes, amountIn, amountOut);
    }

    /// @notice Add liquidity to AMM
    /// @dev Mints LP tokens proportional to added liquidity
    function addLiquidity(uint256 yesAmount, uint256 noAmount) external {
        // Transfer shares from LP
        yesToken.burn(msg.sender, yesAmount);
        noToken.burn(msg.sender, noAmount);

        // Update reserves
        yesReserve += yesAmount;
        noReserve += noAmount;

        // Mint LP tokens (simplified, use actual LP token in production)
        // ...
    }

    /// @notice Resolve market
    /// @dev Only oracle can resolve
    function resolve(Outcome _outcome) external {
        require(msg.sender == oracle, "Not oracle");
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
            // Invalid outcome: refund both YES and NO equally
            // (users can redeem either share for 0.5 collateral)
            revert("Invalid outcome - use refund()");
        }
    }
}
```

**Key Design Decisions:**
1. **Mint/Burn Pattern:** Users mint YES+NO shares by depositing collateral (always 1:1)
2. **AMM for Instant Liquidity:** Constant product formula (Uniswap V2 style)
3. **Order Book for Price Discovery:** Off-chain matching, on-chain settlement (Phase 2b)
4. **LP Incentives:** LPs earn 0.2% fee on all swaps

### 2. Order Book Implementation (Off-Chain Matching)

**Architecture: Hybrid AMM + Order Book**

```
┌─────────────────────────────────────────┐
│ User wants to buy YES at $0.60          │
└────────────┬────────────────────────────┘
             │
             v
┌─────────────────────────────────────────┐
│ 1. Check Order Book (off-chain)         │
│    - Matching sell order at $0.60?      │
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
│ Execute     │   │ Fallback to │
│ Order Match │   │ AMM Swap    │
│ (on-chain)  │   │ (on-chain)  │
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
  price: number; // 0.01 to 0.99
  size: number;
  timestamp: number;
}

class OrderBookService {
  private redis: Redis;

  // Place limit order (off-chain)
  async placeOrder(order: Order): Promise<string> {
    // Validate price (0.01 - 0.99)
    if (order.price < 0.01 || order.price > 0.99) {
      throw new Error('Invalid price');
    }

    // Store in Redis sorted set (sorted by price)
    const key = `orderbook:${marketId}:${order.side}:${order.token}`;
    await this.redis.zadd(key, order.price, JSON.stringify(order));

    // Attempt to match immediately
    await this.matchOrders(marketId);

    return order.id;
  }

  // Match orders (off-chain)
  async matchOrders(marketId: string): Promise<void> {
    // Get best bid and ask
    const bestBid = await this.getBestBid(marketId, 'YES');
    const bestAsk = await this.getBestAsk(marketId, 'YES');

    // Match if bid >= ask
    if (bestBid && bestAsk && bestBid.price >= bestAsk.price) {
      const matchedSize = Math.min(bestBid.size, bestAsk.size);

      // Execute match on-chain via relayer
      await this.executeMatch(bestBid, bestAsk, matchedSize);

      // Update order book
      await this.updateOrders(bestBid, bestAsk, matchedSize);
    }
  }

  // Execute matched trade on-chain
  async executeMatch(bid: Order, ask: Order, size: number): Promise<void> {
    // Prepare transaction
    const tx = await binaryMarket.executeMatch(
      bid.user,
      ask.user,
      bid.token === 'YES' ? true : false,
      size,
      bid.price
    );

    // Relayer submits transaction
    await relayer.submit(tx);
  }
}
```

**Smart Contract: Order Settlement**

```solidity
/// @notice Execute matched order (called by relayer)
/// @dev Transfers shares between buyer and seller
function executeMatch(
    address buyer,
    address seller,
    bool isYes,
    uint256 size,
    uint256 price // in basis points (6000 = $0.60)
) external onlyRelayer {
    // Calculate amounts
    uint256 buyerCost = (size * price) / 10000;
    uint256 sellerPayout = buyerCost * (10000 - FEE_BPS) / 10000;

    if (isYes) {
        // Buyer gets YES, seller gets collateral
        yesToken.transfer(buyer, size);
        collateral.transfer(seller, sellerPayout);
    } else {
        // Buyer gets NO, seller gets collateral
        noToken.transfer(buyer, size);
        collateral.transfer(seller, sellerPayout);
    }

    emit OrderExecuted(buyer, seller, isYes, size, price);
}
```

**Why Off-Chain Order Book?**
- ✅ **Lower Gas Costs:** Matching happens off-chain, only settlement on-chain
- ✅ **Faster UX:** <500ms order matching vs 3-second block time
- ✅ **Easier to Iterate:** Can update matching algorithm without contract changes
- ⚠️ **Centralization Risk:** Relayer can censor orders (mitigate: run multiple relayers)

### 3. Liquidity Provider (LP) System

**LP Token:** `BinaryMarketLP.sol` (ERC20)

```solidity
/// @notice Add liquidity to market AMM
/// @param yesAmount Amount of YES shares to add
/// @param noAmount Amount of NO shares to add
/// @return lpTokens Amount of LP tokens minted
function addLiquidity(
    uint256 yesAmount,
    uint256 noAmount
) external returns (uint256 lpTokens) {
    require(yesAmount > 0 && noAmount > 0, "Invalid amounts");

    // Transfer shares from LP
    yesToken.transferFrom(msg.sender, address(this), yesAmount);
    noToken.transferFrom(msg.sender, address(this), noAmount);

    // Calculate LP tokens to mint (proportional to share of pool)
    uint256 totalLPSupply = lpToken.totalSupply();
    if (totalLPSupply == 0) {
        // First LP: mint LP tokens = sqrt(yes * no)
        lpTokens = Math.sqrt(yesAmount * noAmount);
    } else {
        // Subsequent LPs: mint proportional to existing pool
        lpTokens = Math.min(
            (yesAmount * totalLPSupply) / yesReserve,
            (noAmount * totalLPSupply) / noReserve
        );
    }

    // Update reserves
    yesReserve += yesAmount;
    noReserve += noAmount;

    // Mint LP tokens
    lpToken.mint(msg.sender, lpTokens);

    emit LiquidityAdded(msg.sender, yesAmount, noAmount, lpTokens);
}

/// @notice Remove liquidity from market AMM
/// @param lpTokens Amount of LP tokens to burn
/// @return yesAmount YES shares returned
/// @return noAmount NO shares returned
function removeLiquidity(
    uint256 lpTokens
) external returns (uint256 yesAmount, uint256 noAmount) {
    require(lpTokens > 0, "Invalid amount");

    uint256 totalLPSupply = lpToken.totalSupply();

    // Calculate share of reserves
    yesAmount = (lpTokens * yesReserve) / totalLPSupply;
    noAmount = (lpTokens * noReserve) / totalLPSupply;

    // Update reserves
    yesReserve -= yesAmount;
    noReserve -= noAmount;

    // Burn LP tokens
    lpToken.burn(msg.sender, lpTokens);

    // Transfer shares to LP
    yesToken.transfer(msg.sender, yesAmount);
    noToken.transfer(msg.sender, noAmount);

    emit LiquidityRemoved(msg.sender, yesAmount, noAmount, lpTokens);
}
```

**LP Fee Distribution:**
- **Fee:** 0.2% on all swaps (goes to LPs)
- **APY Calculation:** `APY = (24h volume * 0.002 * 365) / TVL`
- **Example:** $10K daily volume, $100K TVL → APY = (10K * 0.002 * 365) / 100K = **7.3%**

### 4. Frontend UX

#### A. Market Type Selection (Curator)
```
Create Market:
☐ ChallengerMode (You vs Bettors)
☐ Binary Market (YES/NO trading)

Selected: Binary Market

Question: "Will Bitcoin reach $100K by Dec 31, 2026?"

Initial Liquidity (Optional):
YES shares: [1000]
NO shares: [1000]
(Creates balanced $0.50/$0.50 market)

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
│ Your Order:                              │
│ Buy [YES ▼] at [$0.60   ] (Limit Order) │
│ Amount: [100 shares]                     │
│ Total Cost: $60                          │
│                                          │
│ [Place Limit Order] [Market Order]      │
└─────────────────────────────────────────┘
```

#### C. LP Dashboard
```
Your Liquidity Positions:
1. "Bitcoin $100K?" - $2,500 deposited - APY: 12.3%
   [Remove Liquidity]

2. "Will Liquid win IEM?" - $500 deposited - APY: 8.1%
   [Remove Liquidity]

Total LP Earnings: $42 (last 7 days)
```

---

## Implementation Phases

### Phase 2a: AMM Only (Month 4-5)
**Scope:** Binary markets with AMM (no order book yet)
- Deploy `BinaryMarket.sol` contracts
- Frontend: Market creation + instant swap UI
- Backend: Index binary market events
- **Success:** Users can buy/sell YES/NO via AMM

### Phase 2b: Order Book (Month 5-6)
**Scope:** Add off-chain order book with on-chain settlement
- Build order book service (Redis + matching engine)
- Deploy relayer for order execution
- Frontend: Order book UI + limit orders
- **Success:** Order book has ≥$5K depth on top markets

### Phase 2c: LP System (Month 6)
**Scope:** Enable LPs to provide liquidity and earn fees
- Deploy LP token contracts
- Frontend: LP dashboard
- Analytics: LP APY tracking
- **Success:** ≥20 active LPs

---

## Success Metrics (Detailed)

### Phase 2a (AMM Only)
- 20 binary markets created
- 1,000 trades executed via AMM
- $50K volume

### Phase 2b (Order Book)
- 50% of trades via order book (vs 50% AMM)
- Order book depth ≥$5K on top 10 markets
- <5% failed order rate

### Phase 2c (LP System)
- 20 active LPs
- $50K LP TVL
- LP APY ≥15%

---

## Risks & Mitigations

### Risk 1: Low Order Book Liquidity
**Impact:** Orders don't match, users frustrated, fall back to slow AMM
**Probability:** High (50%)
**Mitigation:**
- Market makers incentive program (fee rebates)
- "House" market maker (FusionX provides initial liquidity)
- Fallback to AMM if no match within 5 seconds

### Risk 2: AMM Impermanent Loss for LPs
**Impact:** LPs lose money, withdraw liquidity
**Probability:** Medium (30%)
**Mitigation:**
- Educate LPs on IL risk
- Target markets with balanced YES/NO probability (less IL)
- Higher fees (0.3% instead of 0.2%) if IL becomes issue

### Risk 3: Relayer Centralization
**Impact:** Single point of failure, censorship risk
**Probability:** Low (20%)
**Mitigation:**
- Run 3 independent relayers (2/3 consensus)
- Open-source relayer code (allow community to run)
- Phase 4: Fully decentralized order book (on-chain via L2)

### Risk 4: Binary Market Spam
**Impact:** Too many low-quality markets, UX degrades
**Probability:** Medium (35%)
**Mitigation:**
- Curator reputation system (show dispute rate, volume)
- Minimum collateral requirement ($500)
- Admin can delist spam markets

---

## Open Questions

1. **Order Book Relayer:** Single centralized relayer OR multiple decentralized relayers?
   - **Decision Needed By:** Apr 15
   - **Owner:** CTO + DeFi Engineer

2. **LP Fee Rate:** 0.2% OR 0.3%?
   - **Decision Needed By:** Apr 20
   - **Owner:** PM + CFO

3. **Minimum Market Liquidity:** $100 OR $500 minimum initial liquidity?
   - **Decision Needed By:** Apr 25
   - **Owner:** PM

---

## Timeline & Milestones

| Week | Milestone | Owner |
|------|-----------|-------|
| 1-2 (Apr 1-14) | Binary market contracts deployed | SC Dev |
| 3-4 (Apr 15-28) | AMM swap UI built | FE Team |
| 4-5 (Apr 22-May 5) | Order book service built | BE Team |
| 6 (May 6-12) | Relayer + on-chain settlement | SC Dev + BE |
| 7 (May 13-19) | Order book UI built | FE Team |
| 8 (May 20-26) | LP system deployed | SC Dev |
| 9 (May 27-Jun 2) | LP dashboard UI | FE Team |
| 10 (Jun 3-30) | Testing, bug fixes, marketing push | Team |

**Target Launch:** June 30, 2026

---

**END OF PRD - PHASE 2**
