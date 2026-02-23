# FusionX 2026 Product Roadmap

**Last Updated:** February 13, 2026
**Status:** Planning Complete, Ready for Execution
**GitLab Project:** https://gitlab.com/fusionx3/fusionx-bnb
**Memory Keeper Session:** fusionx-roadmap-2026 (`c0a20802-821a-4c74-94e5-8971b2195df2`)

---

## Executive Summary

**Mission:** Build the leading prediction market platform for esports and niche communities.

**Strategic Focus:** Esports niche first (low competition, community alignment) → Expand to broader prediction markets after PMF validation.

**Timeline:** 12 months from POC (0 users) to $500K TVL with 500 curators and 20K bettors.

**Revenue Model:** Platform fees (2%) + curator revenue share (1%).

---

## Roadmap Overview

```
┌─────────────────────────────────────────────────────────┐
│ Q1 2026: Foundation + Open Beta                         │
│ ├── Phase 0: Foundation (Month 1-2)                     │
│ │   └── Audit, Backend, Analytics, Admin Payout        │
│ └── Phase 1: Open Beta (Month 3)                        │
│     └── Admin Panel, Curator Interface                  │
│                                                          │
│ Target: 50 curators, 2K bettors, $50K TVL               │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ Q2 2026: Polymarket Model                               │
│ └── Phase 2: Binary Outcomes + Order Book (Month 4-6)   │
│     ├── 2a: AMM Only                                    │
│     ├── 2b: Order Book                                  │
│     └── 2c: LP System                                   │
│                                                          │
│ Target: 200 curators, 8K bettors, $200K TVL             │
└─────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────┐
│ Q3 2026: Fixed Odds + Scale                             │
│ └── Phase 3: Sportsbook Style (Month 7-9)               │
│     ├── 3a: Fixed Odds                                  │
│     ├── 3b: Parlay System                               │
│     └── 3c: Dynamic Odds                                │
│                                                          │
│ Target: 500 curators, 20K bettors, $500K TVL            │
│ **PROFITABILITY ACHIEVED**                              │
└─────────────────────────────────────────────────────────┘
```

---

## Phase Breakdown

### Phase 0: Foundation (Feb 13 - Mar 31)

**GitLab Milestone:** [Q1 2026 - Foundation & Open Beta](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/1)
**GitLab Epic:** [Issue #1](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/1)
**PRD:** [PRD-Phase0-Foundation.md](./PRD-Phase0-Foundation.md)

**Goal:** Eliminate technical debt and security risks BEFORE building features.

**Key Deliverables:**
1. **Architecture decisions** (backend framework, database, API design) - DUE FEB 18
2. Smart contract security audit ($40K, OpenZeppelin)
3. Backend MVP (Node.js + PostgreSQL + Redis)
4. Analytics infrastructure (Mixpanel)
5. Admin payout approval mechanism (multisig + timelock)

**Success Criteria:**
- ✅ Audit completed, 0 unresolved Critical/High issues
- ✅ Backend API <200ms (p95), Indexer <5s lag
- ✅ Admin payout flow tested on testnet
- ✅ Analytics dashboard live

**Budget:** $140K (audit $40K, infra $6K, team $75K, contingency $15K)

---

### Phase 1: Open Beta (April 2026)

**GitLab Milestone:** [Q1 2026 - Foundation & Open Beta](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/1)
**GitLab Epic:** [Issue #2](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/2)
**PRD:** [PRD-Phase1-OpenBeta.md](./PRD-Phase1-OpenBeta.md)

**Goal:** Ship admin panel + curator flow with 50 curators and 2,000 bettors.

**Key Features:**
1. **Bettor Frontend UI** (`fusionx.xyz`) - MOST CRITICAL
   - Homepage / market discovery (browse, filter, search)
   - Market detail page (view odds, place bets)
   - User dashboard (my bets, claimable winnings)
   - Wallet connection (Sequence SDK - email/social login)
   - Bet placement flow (approve USDT → place bet)
   - Claim winnings flow
   - Dispute flow

2. **Admin Panel** (`admin.fusionx.xyz`)
   - Template management
   - Payout approval dashboard (3/5 multisig, 24h timelock)
   - Curator management (approve/ban)
   - Dispute resolution
   - Analytics dashboard

3. **Curator Interface** (`fusionx.xyz/curate`)
   - Browse + select templates
   - Market creation wizard
   - Resolve markets (submit outcome for admin approval)
   - Earnings dashboard (revenue share tracking)

4. **Backend Services**
   - Event indexer (blockchain → PostgreSQL)
   - Admin API + curator API
   - Redis caching (10s TTL)

4. **Smart Contract Updates** (Phase 0 already completed admin payout approval)
   - Curator whitelist (only approved curators can create markets)

**Success Metrics:**
- 50 active curators (≥1 market/week)
- 2,000 total bettors
- $50,000 TVL
- Time to first bet <30 seconds (p95)
- Admin approval SLA <12 hours (p95)
- D1 retention ≥30%

**Budget:** $110K (infra $8K, marketing $12K, team $75K, contingency $15K)

---

### Phase 2: Polymarket Model (Apr - Jun 2026)

**GitLab Milestone:** [Q2 2026 - Polymarket Model](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/2)
**GitLab Epic:** [Issue #3](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/3)
**PRD:** [PRD-Phase2-Polymarket.md](./PRD-Phase2-Polymarket.md)

**Goal:** Add binary outcome markets with order book to attract prediction market power users.

**Architecture:** CLOB-only (Central Limit Order Book) - **NO AMM, NO LP pools**

**Key Features:**
1. **Binary Outcome Markets**
   - YES/NO share tokens (ERC20)
   - Mint/burn pattern (1 YES + 1 NO = $1 collateral)
   - Pure order book trading (like Polymarket)

2. **Central Limit Order Book (CLOB)**
   - Redis-backed order book (off-chain)
   - Off-chain matching engine (<500ms latency)
   - On-chain settlement via relayer
   - Limit orders + market orders
   - NO AMM fallback

3. **Market Maker Incentives** (No LP Tokens)
   - 0.2% taker fee, 0.1% maker rebate
   - Market maker leaderboard
   - Fee rebate program (up to 100% for top MMs)
   - Earn bid-ask spread + rebates

**Implementation Sub-Phases:**
- **2a (Apr-May):** Binary Markets + Mint/Burn
- **2b (May-Jun):** CLOB + Order Matching
- **2c (Jun):** Market Maker Incentives

**Success Metrics:**
- 200 active curators (↑ 4x)
- 8,000 total bettors (↑ 4x)
- $200,000 TVL (↑ 4x)
- Order book depth ≥$5K on top 10 markets
- <5% failed trade rate
- 20 active market makers (placing limit orders)
- Avg bid-ask spread <2%

**Budget:** $120K (infra $10K, marketing $20K, team $75K, contingency $15K)

---

### Phase 3: Fixed Odds (Jul - Sep 2026)

**GitLab Milestone:** [Q3 2026 - Fixed Odds & Scale](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/3)
**GitLab Epic:** [Issue #4](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/4)
**PRD:** [PRD-Phase3-FixedOdds.md](./PRD-Phase3-FixedOdds.md)

**Goal:** Add traditional sportsbook betting to capture retail sports bettors.

**Key Features:**
1. **Fixed Odds Markets**
   - Pari-mutuel pool system
   - Multi-outcome markets (Team A / B / Draw)
   - Odds displayed as multipliers (1.5x, 2.0x, 3.0x)
   - Optional: Dynamic odds (adjust based on volume)

2. **Parlay System**
   - Combine multiple bets into one
   - Multiplied odds (1.5x * 2.0x * 2.5x = 7.5x)
   - All-or-nothing payout

3. **Sportsbook UX**
   - Traditional sportsbook interface
   - Parlay builder (drag-and-drop)
   - Bet slip (like DraftKings, FanDuel)

**Implementation Sub-Phases:**
- **3a (Jul-Aug):** Fixed Odds
- **3b (Aug-Sep):** Parlay System
- **3c (Sep):** Dynamic Odds

**Success Metrics:**
- 500 active curators (↑ 2.5x)
- 20,000 total bettors (↑ 2.5x)
- $500,000 TVL (↑ 2.5x)
- Fixed odds ≥40% of total volume
- Parlay adoption ≥10% of bets
- **PROFITABILITY:** Platform fees > infrastructure costs

**Budget:** $130K (infra $12K, marketing $28K, team $75K, contingency $15K)

---

## Success Metrics Dashboard

| Metric | Phase 1 (Month 3) | Phase 2 (Month 6) | Phase 3 (Month 9) |
|--------|-------------------|-------------------|-------------------|
| **Active Curators** | 50 | 200 | 500 |
| **Total Bettors** | 2,000 | 8,000 | 20,000 |
| **TVL** | $50K | $200K | $500K |
| **Time to First Bet** | <30s (p95) | <20s (p95) | <15s (p95) |
| **D1 Retention** | ≥30% | ≥35% | ≥40% |
| **Revenue** | ~$1K/mo | ~$4K/mo | ~$10K/mo |
| **Profitability** | ❌ | ❌ | ✅ |

**North Star Metric:** Weekly Active Curators creating markets with ≥5 bets each

---

## Resource Allocation

### Team (6 people)
- 3 Frontend Engineers
- 1 Fullstack CTO
- 1 Smart Contract Dev
- 1 Designer

### Budget (12 months)
| Category | Total |
|----------|-------|
| Audit | $40K |
| Infrastructure (AWS, RPC, tools) | $36K |
| Marketing (curator incentives, ads) | $64K |
| Team Salary | $300K |
| Contingency | $60K |
| **TOTAL** | **$500K** |

**Burn Rate:** $41.6K/month avg
**Runway:** 12 months

---

## Risk Assessment

### Top 5 Risks

**1. Security Exploit Before Audit**
- **Impact:** Loss of funds, platform death
- **Probability:** High (30%)
- **Mitigation:** Audit BEFORE open beta with real funds

**2. Curator Cold Start Problem**
- **Impact:** No supply → No bettors → No traction
- **Probability:** Medium (40%)
- **Mitigation:** Pre-launch outreach to 100 influencers, 2x revenue share for first 50

**3. Admin Approval Bottleneck**
- **Impact:** Payouts delayed >24h → User churn
- **Probability:** Medium (30%)
- **Mitigation:** SLA monitoring, on-call rotation, automate low-risk approvals

**4. Low Order Book Liquidity (Phase 2)**
- **Impact:** Orders don't match, poor UX
- **Probability:** High (50%)
- **Mitigation:** Market maker incentives, house MM, AMM fallback

**5. Regulatory Action**
- **Impact:** Forced shutdown
- **Probability:** Low (5%)
- **Mitigation:** Legal review, no US users initially, pivot to "skill-based" if needed

---

## Open Questions (Decisions Needed)

### Phase 0
1. **Backend Framework:** Node.js + NestJS OR Go OR Python?
   - **Decision By:** Feb 15
   - **Owner:** CTO
   - **Recommendation:** Node.js + TypeScript + NestJS (team skillset, fast iteration)

2. **Database Strategy:** Keep MongoDB + DynamoDB OR consolidate to PostgreSQL?
   - **Decision By:** Feb 18
   - **Owner:** CTO
   - **Recommendation:** Consolidate to PostgreSQL + Redis (simpler, lower cost)

3. **API Architecture:** REST OR GraphQL OR gRPC?
   - **Decision By:** Feb 15
   - **Owner:** CTO
   - **Recommendation:** REST for MVP (simple, fast to implement)

4. **Monolith vs Microservices:** Modular monolith OR microservices?
   - **Decision By:** Feb 15
   - **Owner:** CTO
   - **Recommendation:** Modular monolith (6-person team, ship fast)

5. **Audit Firm:** OpenZeppelin ($40K, 4 weeks) OR Trail of Bits ($50K, 5 weeks)?
   - **Decision By:** Feb 15
   - **Owner:** CTO + SC Dev
   - **Recommendation:** OpenZeppelin (best balance of cost/quality/speed)

6. **Analytics Tool:** Mixpanel (paid) OR PostHog (self-hosted free)?
   - **Decision By:** Feb 20
   - **Owner:** CTO + PM
   - **Recommendation:** Mixpanel for MVP (ship fast), migrate later

### Phase 1
4. **Revenue Share:** 1% for curators, 2% platform fee?
   - **Decision By:** Mar 15
   - **Owner:** PM + CFO

5. **Curator Vetting:** Manual approval OR automated (follower threshold)?
   - **Decision By:** Mar 18
   - **Owner:** PM + CMO
   - **Recommendation:** Manual initially (quality control), automate later

### Phase 2
6. **Order Book Relayer:** Single centralized OR multiple decentralized?
   - **Decision By:** Apr 15
   - **Owner:** CTO + DeFi Engineer

7. **LP Fee Rate:** 0.2% OR 0.3%?
   - **Decision By:** Apr 20
   - **Owner:** PM + CFO

### Phase 3
8. **Dynamic Odds:** Enable real-time adjustment OR keep fixed?
   - **Decision By:** Jul 15
   - **Owner:** PM + DeFi Engineer

9. **Parlay Limit:** Max 3 legs OR 5 legs OR unlimited?
   - **Decision By:** Jul 20
   - **Owner:** PM

---

## GitLab Organization

### Milestones
1. [Q1 2026 - Foundation & Open Beta](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/1)
2. [Q2 2026 - Polymarket Model](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/2)
3. [Q3 2026 - Fixed Odds & Scale](https://gitlab.com/fusionx3/fusionx-bnb/-/milestones/3)

### Epic Issues
1. [#1: Phase 0 - Foundation](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/1)
2. [#2: Phase 1 - Open Beta](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/2)
3. [#3: Phase 2 - Polymarket Model](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/3)
4. [#4: Phase 3 - Fixed Odds](https://gitlab.com/fusionx3/fusionx-bnb/-/issues/4)

### Labels
- `phase-0`, `phase-1`, `phase-2`, `phase-3`
- `foundation`, `open-beta`, `polymarket`, `fixed-odds`
- `security`, `audit`, `backend`, `frontend`, `smart-contracts`
- `p0` (blocker), `p1` (critical), `p2` (important)

---

## Next Steps

### Immediate (This Week)
1. ✅ Roadmap design complete
2. ✅ PRDs created for all 3 phases (including Bettor UI + Architecture Decisions)
3. ✅ GitLab milestones and epic issues created
4. [ ] **DECISION (FEB 15):** Backend framework (Node.js + NestJS recommended)
5. [ ] **DECISION (FEB 15):** API architecture (REST recommended)
6. [ ] **DECISION (FEB 15):** Monolith vs microservices (modular monolith recommended)
7. [ ] **DECISION (FEB 15):** Select audit firm (OpenZeppelin recommended)
8. [ ] **DECISION (FEB 18):** Database strategy (PostgreSQL + Redis recommended)
9. [ ] **DECISION (FEB 20):** Analytics tool (Mixpanel for MVP)
10. [ ] Code freeze for audit prep (smart contracts)
11. [ ] Pre-launch outreach to 100 esports influencers (CMO)

### Next Week (Feb 20-26)
1. [ ] Audit materials prepared and sent
2. [ ] Backend MVP development starts
3. [ ] Analytics infrastructure setup
4. [ ] Multisig wallet configured (3/5, 24h timelock)

### Month 1 Complete (Mar 31)
1. [ ] Phase 0 foundation complete (audit, backend, analytics)
2. [ ] Ready to start Phase 1 (admin panel + curator interface)

---

## Document Index

- **Roadmap Summary:** [ROADMAP-2026.md](./ROADMAP-2026.md) (this file)
- **Phase 0 PRD:** [PRD-Phase0-Foundation.md](./PRD-Phase0-Foundation.md)
- **Phase 1 PRD:** [PRD-Phase1-OpenBeta.md](./PRD-Phase1-OpenBeta.md)
- **Phase 2 PRD:** [PRD-Phase2-Polymarket.md](./PRD-Phase2-Polymarket.md)
- **Phase 3 PRD:** [PRD-Phase3-FixedOdds.md](./PRD-Phase3-FixedOdds.md)
- **GitLab Project:** https://gitlab.com/fusionx3/fusionx-bnb
- **Memory Keeper Session:** fusionx-roadmap-2026 (`c0a20802-821a-4c74-94e5-8971b2195df2`)

---

**Prepared by:** Senior Product Manager
**Date:** February 13, 2026
**Status:** ✅ Planning Complete - Ready for Execution
