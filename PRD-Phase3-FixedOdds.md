# PRD: Phase 3 - Fixed Odds (Sportsbook Style)

**Product:** FusionX Prediction Market Platform
**Phase:** Fixed Odds (Month 9)
**Owner:** Product Manager + DeFi Engineer
**Status:** Todo
**Priority:** P1 (Market Expansion)
**Target Date:** September 30, 2026
**Dependencies:** Phase 2 Polymarket Model complete

---

## Problem Statement

**Market Gap:** Traditional sports bettors are familiar with **fixed odds** (e.g., Team A -150, Team B +130), NOT binary outcome probabilities.

**User Feedback from Phase 1-2:**
- "I don't understand what $0.65 YES means"
- "Where are the odds like in a sportsbook?"
- "Can I parlay multiple bets?"

**Business Impact:**
- Missing $80B global sports betting market
- Esports bettors understand odds (1.5x, 2.0x) better than probabilities
- Competitors (Azuro, SX Bet) have fixed odds → We need parity

---

## Success Criteria

### Phase 3 Success Metrics (End of Month 9)
- [ ] 500 active curators (↑ 2.5x from Phase 2)
- [ ] 20,000 total bettors (↑ 2.5x from Phase 2)
- [ ] $500,000 TVL (↑ 2.5x from Phase 2)
- [ ] Fixed odds markets generate ≥40% of total volume
- [ ] Parlay adoption: ≥10% of bets are parlays
- [ ] **Profitability:** Platform fees > infrastructure costs

### Exit Criteria to Phase 4 (Scale)
- Product-market fit validated across all 3 betting types
- Revenue run rate: $10K/month
- Ready for multi-chain expansion

---

## User Stories

### As a Sports Bettor (Traditional)
- I want to see odds like "-150" or "1.67x" so that I understand the payout
- I want to bet on multi-outcome markets (Team A / Team B / Draw) not just binary
- I want to parlay multiple bets so that I can win bigger payouts
- I want to see my potential payout BEFORE I bet

### As a Curator (Esports Influencer)
- I want to set fixed odds on my markets so that I attract sports bettors
- I want to create multi-outcome markets (not just YES/NO)
- I want to offer parlays so that my markets are more engaging

### As an Advanced Bettor
- I want odds to adjust dynamically based on bet volume (real-time price discovery)
- I want to cash out early (sell my bet before event ends)

---

## Technical Specification

### 1. Fixed Odds Market Structure

**Pari-Mutuel Pool System:**
- All bets go into a pool
- Winners split the pool based on odds
- Odds are **fixed at bet placement** (not resolution)

**Example:**
```
Market: "Who will win IEM Katowice?"
- Team Liquid: 1.5x odds
- FaZe Clan: 2.0x odds
- G2 Esports: 3.0x odds

Bets:
- Alice bets $100 on Liquid (1.5x) → Potential payout: $150
- Bob bets $50 on FaZe (2.0x) → Potential payout: $100
- Charlie bets $25 on G2 (3.0x) → Potential payout: $75

Total Pool: $175 (minus 2% platform fee = $171.50)

Outcome: FaZe wins
- Bob gets: $100 (his winnings)
- Remaining pool: $71.50 goes to house OR redistributed (TBD)
```

**Smart Contract: `FixedOddsMarket.sol`**

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract FixedOddsMarket {
    struct Outcome {
        string name;
        uint256 odds; // e.g., 1.5e18 = 1.5x
        uint256 totalBets;
    }

    struct Bet {
        address bettor;
        uint256 outcomeId;
        uint256 amount;
        uint256 odds; // Locked at bet placement
        bool claimed;
    }

    Outcome[] public outcomes;
    Bet[] public bets;
    mapping(address => uint256[]) public userBets;

    uint256 public totalPool;
    uint256 public constant FEE_BPS = 200; // 2%
    uint256 public winningOutcome;
    bool public resolved;

    /// @notice Place bet on an outcome
    function placeBet(uint256 outcomeId, uint256 amount) external {
        require(outcomeId < outcomes.length, "Invalid outcome");
        require(!resolved, "Market resolved");

        // Transfer collateral
        collateral.transferFrom(msg.sender, address(this), amount);

        // Record bet with current odds (fixed)
        bets.push(Bet({
            bettor: msg.sender,
            outcomeId: outcomeId,
            amount: amount,
            odds: outcomes[outcomeId].odds,
            claimed: false
        }));

        userBets[msg.sender].push(bets.length - 1);

        // Update pools
        outcomes[outcomeId].totalBets += amount;
        totalPool += amount;

        // (Optional) Adjust odds dynamically based on bet volume
        _adjustOdds(outcomeId);

        emit BetPlaced(msg.sender, outcomeId, amount, outcomes[outcomeId].odds);
    }

    /// @notice Resolve market
    function resolve(uint256 _winningOutcome) external onlyOracle {
        require(!resolved, "Already resolved");
        winningOutcome = _winningOutcome;
        resolved = true;
        emit MarketResolved(_winningOutcome);
    }

    /// @notice Claim winnings
    function claim(uint256 betId) external {
        Bet storage bet = bets[betId];
        require(bet.bettor == msg.sender, "Not your bet");
        require(resolved, "Not resolved");
        require(!bet.claimed, "Already claimed");
        require(bet.outcomeId == winningOutcome, "Not a winning bet");

        uint256 payout = (bet.amount * bet.odds) / 1e18;

        // Deduct platform fee
        uint256 fee = (payout * FEE_BPS) / 10000;
        uint256 netPayout = payout - fee;

        bet.claimed = true;
        collateral.transfer(msg.sender, netPayout);

        emit BetClaimed(msg.sender, betId, netPayout);
    }

    /// @notice Adjust odds dynamically based on bet volume (optional)
    function _adjustOdds(uint256 outcomeId) internal {
        // Simple model: odds decrease as more bets come in
        // More bets = lower odds (higher implied probability)

        uint256 totalBets = outcomes[outcomeId].totalBets;
        uint256 outcomeShare = (totalBets * 1e18) / totalPool;

        // Example: if outcome has 60% of bets, odds = 1.67x (1 / 0.6)
        // outcomes[outcomeId].odds = 1e18 / (outcomeShare / 1e18);
        // (More sophisticated models in production)
    }
}
```

### 2. Parlay (Multi-Bet) System

**Parlay:** Combine multiple bets into one. All must win for payout. Higher risk, higher reward.

**Example:**
```
Parlay:
- Liquid wins IEM (1.5x)
- FaZe wins DreamHack (2.0x)
- G2 wins Blast Premier (2.5x)

Combined odds: 1.5 * 2.0 * 2.5 = 7.5x

Bet: $100
Potential Payout: $750

If ANY bet loses, parlay loses (all or nothing)
```

**Smart Contract: `ParlayManager.sol`**

```solidity
contract ParlayManager {
    struct ParlayBet {
        address bettor;
        uint256[] marketIds;
        uint256[] outcomeIds;
        uint256[] odds;
        uint256 amount;
        uint256 combinedOdds; // Product of all odds
        bool claimed;
    }

    ParlayBet[] public parlays;

    /// @notice Place parlay bet
    function placeParlay(
        uint256[] calldata marketIds,
        uint256[] calldata outcomeIds,
        uint256 amount
    ) external {
        require(marketIds.length > 1, "Need multiple markets");
        require(marketIds.length == outcomeIds.length, "Length mismatch");

        uint256 combinedOdds = 1e18;
        uint256[] memory odds = new uint256[](marketIds.length);

        // Calculate combined odds
        for (uint256 i = 0; i < marketIds.length; i++) {
            FixedOddsMarket market = FixedOddsMarket(markets[marketIds[i]]);
            uint256 currentOdds = market.outcomes(outcomeIds[i]).odds;
            odds[i] = currentOdds;
            combinedOdds = (combinedOdds * currentOdds) / 1e18;
        }

        // Transfer collateral
        collateral.transferFrom(msg.sender, address(this), amount);

        // Record parlay
        parlays.push(ParlayBet({
            bettor: msg.sender,
            marketIds: marketIds,
            outcomeIds: outcomeIds,
            odds: odds,
            amount: amount,
            combinedOdds: combinedOdds,
            claimed: false
        }));

        emit ParlayPlaced(msg.sender, marketIds, outcomeIds, combinedOdds);
    }

    /// @notice Claim parlay winnings
    /// @dev Only pays out if ALL bets won
    function claimParlay(uint256 parlayId) external {
        ParlayBet storage parlay = parlays[parlayId];
        require(parlay.bettor == msg.sender, "Not your parlay");
        require(!parlay.claimed, "Already claimed");

        // Check if all markets resolved correctly
        for (uint256 i = 0; i < parlay.marketIds.length; i++) {
            FixedOddsMarket market = FixedOddsMarket(markets[parlay.marketIds[i]]);
            require(market.resolved(), "Market not resolved");
            require(market.winningOutcome() == parlay.outcomeIds[i], "Parlay lost");
        }

        // Calculate payout
        uint256 payout = (parlay.amount * parlay.combinedOdds) / 1e18;
        uint256 fee = (payout * FEE_BPS) / 10000;
        uint256 netPayout = payout - fee;

        parlay.claimed = true;
        collateral.transfer(msg.sender, netPayout);

        emit ParlayClaimed(msg.sender, parlayId, netPayout);
    }
}
```

### 3. Dynamic Odds (Optional Enhancement)

**Real-Time Odds Adjustment:**
- Odds change based on bet volume (more bets → lower odds)
- Similar to sportsbooks (odds shorten as favorites get more bets)

**Algorithm:**
```
New Odds = Initial Odds * (1 - BetShare * AdjustmentFactor)

Example:
- Initial Odds: 2.0x
- Bet Share: 60% of pool on this outcome
- Adjustment Factor: 0.5
- New Odds: 2.0 * (1 - 0.6 * 0.5) = 2.0 * 0.7 = 1.4x
```

**Implementation:**
- Calculate new odds on every bet placement
- Display current odds vs user's locked odds
- Frontend shows odds movement (e.g., "Liquid 1.5x → 1.4x ↓")

### 4. Frontend UX

#### A. Fixed Odds Market View
```
┌─────────────────────────────────────────┐
│ IEM Katowice 2026 Winner                │
├─────────────────────────────────────────┤
│ Team Liquid        1.5x   [$100 bet → $150]│
│ [Bet Now]          ↓ -0.1x (trending down) │
│                                          │
│ FaZe Clan          2.0x   [$100 bet → $200]│
│ [Bet Now]          → 0.0x (stable)        │
│                                          │
│ G2 Esports         3.0x   [$100 bet → $300]│
│ [Bet Now]          ↑ +0.2x (trending up)  │
├─────────────────────────────────────────┤
│ Total Pool: $45,200                      │
│ Your Potential Payout: Calculate below   │
└─────────────────────────────────────────┘
```

#### B. Parlay Builder
```
Build Your Parlay:

Selected Bets:
1. ☑ Liquid wins IEM (1.5x)
2. ☑ FaZe wins DreamHack (2.0x)
3. ☑ G2 wins Blast (2.5x)

[+ Add Another Bet]

Combined Odds: 7.5x
Bet Amount: [$100]
Potential Payout: $750

Risk: All 3 must win for payout
Probability: ~13% (1 / 7.5)

[Place Parlay Bet]
```

#### C. Bet Slip (Sportsbook Style)
```
Your Bet Slip:

Single Bets:
- Liquid wins IEM: $50 @ 1.5x → Payout: $75
- FaZe wins DreamHack: $30 @ 2.0x → Payout: $60

Parlays:
- 3-leg parlay: $20 @ 7.5x → Payout: $150

Total Risk: $100
Total Potential Win: $285

[Confirm All Bets]
```

---

## Implementation Phases

### Phase 3a: Fixed Odds (Month 7-8)
**Scope:** Basic fixed odds markets (no dynamic odds, no parlays)
- Deploy `FixedOddsMarket.sol`
- Frontend: Sportsbook-style UI
- Backend: Index fixed odds events
- **Success:** Users can bet on multi-outcome markets

### Phase 3b: Parlay System (Month 8-9)
**Scope:** Enable multi-bet parlays
- Deploy `ParlayManager.sol`
- Frontend: Parlay builder UI
- **Success:** ≥10% of bets are parlays

### Phase 3c: Dynamic Odds (Month 9)
**Scope:** Real-time odds adjustment based on volume
- Implement odds adjustment algorithm
- Frontend: Show odds movement
- **Success:** Odds adjust smoothly, no exploits

---

## Success Metrics (Detailed)

### Phase 3a (Fixed Odds)
- 100 fixed odds markets created
- 2,000 bets placed
- $100K volume

### Phase 3b (Parlays)
- 500 parlay bets placed
- Avg parlay size: 3 legs
- Parlay volume: $50K

### Phase 3c (Dynamic Odds)
- Odds adjust on 80% of markets (high volume markets)
- No odds manipulation exploits
- User satisfaction: ≥4/5 stars

---

## Risks & Mitigations

### Risk 1: Pari-Mutuel Pool Imbalance
**Impact:** One outcome gets 90% of bets → Not enough pool to pay winners
**Probability:** Medium (30%)
**Mitigation:**
- Cap maximum payout per bet (e.g., 10x)
- House provides "reserve liquidity" to cover payouts
- Odds adjust dynamically to discourage heavy favorites

### Risk 2: Parlay Complexity Confuses Users
**Impact:** Low adoption, users stick to single bets
**Probability:** Medium (25%)
**Mitigation:**
- Clear parlay explainer (risk vs reward)
- Show probability of winning parlay
- Suggested parlays (curated by experts)

### Risk 3: Odds Manipulation
**Impact:** Users exploit odds algorithm with coordinated bets
**Probability:** Low (15%)
**Mitigation:**
- Rate limit bet placement (max 1 bet per block per user)
- Minimum bet size ($10) to prevent spam
- Monitor for anomalous betting patterns

### Risk 4: Parlay Gas Costs Too High
**Impact:** Placing 5-leg parlay costs $5 gas → Not economical
**Probability:** Low (10%)
**Mitigation:**
- Batch parlay bets (submit all legs in one tx)
- Gas sponsorship for parlays (Sequence SDK)
- L2 deployment (Phase 4) for lower gas

---

## Open Questions

1. **Dynamic Odds:** Enable real-time odds adjustment OR keep fixed?
   - **Decision Needed By:** Jul 15
   - **Owner:** PM + DeFi Engineer

2. **Parlay Limit:** Max 3 legs OR 5 legs OR unlimited?
   - **Decision Needed By:** Jul 20
   - **Owner:** PM

3. **House Reserve:** Should FusionX provide reserve liquidity for payouts?
   - **Decision Needed By:** Jul 25
   - **Owner:** CFO

---

## Timeline & Milestones

| Week | Milestone | Owner |
|------|-----------|-------|
| 1-2 (Jul 1-14) | Fixed odds contracts deployed | SC Dev |
| 3-4 (Jul 15-28) | Sportsbook UI built | FE Team |
| 5-6 (Jul 29-Aug 11) | Parlay contracts deployed | SC Dev |
| 7 (Aug 12-18) | Parlay builder UI | FE Team |
| 8-9 (Aug 19-Sep 1) | Dynamic odds algorithm | BE + SC |
| 10 (Sep 2-30) | Testing, marketing push, profitability validation | Team |

**Target Launch:** September 30, 2026

---

**END OF PRD - PHASE 3**
