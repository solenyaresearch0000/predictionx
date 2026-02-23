# PRD: Phase 0 - Foundation

**Product:** FusionX Prediction Market Platform
**Phase:** Foundation (Month 1-2)
**Owner:** CTO + Smart Contract Lead
**Status:** Todo
**Priority:** P0 (Blocker for Open Beta)
**Target Dates:** Feb 13 - Mar 31, 2026

---

## Problem Statement

FusionX cannot launch open beta with real user funds without:
1. **Security audit** - Unaudited contracts with admin payout control = high exploit risk
2. **Backend infrastructure** - RPC-only architecture is too slow and doesn't scale
3. **Analytics** - Cannot measure success metrics (time to first bet, retention, TVL)
4. **Admin payout mechanism** - Current contracts allow immediate claims after resolution

**User Impact:** Without this foundation, we risk:
- Loss of funds due to security exploits
- Poor UX (slow load times, failed transactions)
- No visibility into product performance
- Inability to manage disputes or control payouts

---

## Success Criteria

### Must-Have (P0)
- [ ] **Architecture decisions finalized** (backend framework, database, API design)
- [ ] Smart contract security audit completed by reputable firm (Trail of Bits, OpenZeppelin, Spearbit)
- [ ] Zero critical or high-severity vulnerabilities unresolved
- [ ] Backend indexer syncing blockchain events with <5 second lag
- [ ] Analytics tracking all key user actions (wallet connect, bet placed, claim)
- [ ] Admin payout approval mechanism deployed and tested
- [ ] Multisig wallet (3/5) configured with 24h timelock

### Nice-to-Have (P1)
- [ ] Load testing: backend handles 1000 concurrent users
- [ ] Monitoring dashboards (Grafana + Prometheus)
- [ ] Automated alerts for failed transactions, indexer lag, security events

---

## User Stories

### As a Platform Admin
- I want contracts audited so that I can launch with confidence that funds are secure
- I want to approve/reject payouts so that I can resolve disputes fairly
- I want analytics dashboards so that I can track platform growth and identify issues

### As a Developer
- I want a backend API so that frontend doesn't directly query slow RPCs
- I want monitoring so that I can detect and fix issues before users notice
- I want automated tests so that I can ship features without breaking existing functionality

### As a Bettor (Future User)
- I want my funds to be secure so that I don't lose money to exploits
- I want fast load times so that I can bet quickly before odds change
- I want fair dispute resolution so that I get paid when I win

---

## Technical Specification

### 0. Architecture Decisions (PREREQUISITE)

**Priority:** P0 - Must complete BEFORE backend development starts

**Decision Timeline:** All decisions due by Feb 18, 2026

#### Decision 1: Backend Framework

**Options:**
- **Node.js + TypeScript + NestJS** ✅ RECOMMENDED
  - Team already familiar with TypeScript (React background)
  - Large ecosystem, fast development
  - NestJS provides structure (modules, DI, built-in testing)

- **Go + Gin/Echo**
  - Better performance, but team learning curve
  - Slower development velocity

- **Python + FastAPI**
  - Good for ML/analytics, but performance concerns

**Recommendation:** Node.js + TypeScript + NestJS
- Best fit for team skillset
- Fast iteration (critical for startup)
- Can add Go microservices later for hot paths

**Decision Deadline:** Feb 15, 2026 | **Owner:** CTO

---

#### Decision 2: Database Strategy

**Current State:** User mentioned MongoDB + DynamoDB in use

**Options:**
- **A. Keep MongoDB + DynamoDB**
  - MongoDB: Markets, bets, user data
  - DynamoDB: Event logs (high write throughput)
  - ❌ Two databases = more complexity + higher costs

- **B. Consolidate to PostgreSQL** ✅ RECOMMENDED
  - Single database for all data
  - JSONB columns for flexible schema
  - Proven performance for read-heavy workloads
  - Lower costs, simpler to manage

- **C. PostgreSQL + Redis only**
  - PostgreSQL: Primary database
  - Redis: Caching + pub/sub + sessions
  - ✅ Simple, cost-effective

**Recommendation:** Consolidate to PostgreSQL + Redis
- Reduce complexity (one primary DB instead of two)
- Lower costs (~$40/month vs ~$70/month)
- Team likely familiar with PostgreSQL
- Can always add specialized DBs later (TimescaleDB, ClickHouse)

**Decision Deadline:** Feb 18, 2026 | **Owner:** CTO

---

#### Decision 3: ORM/Query Builder

**Options:**
- **Prisma** ✅ RECOMMENDED
  - Type-safe queries (catches errors at compile time)
  - Auto-generated TypeScript types
  - Best developer experience

- **TypeORM**
  - More mature, larger community
  - Active Record pattern

- **Drizzle**
  - Lightweight, SQL-first
  - Growing community

**Recommendation:** Prisma
- Best TypeScript DX
- Type safety catches bugs early
- Auto-migration generation

**Decision Deadline:** Feb 18, 2026 | **Owner:** CTO

---

#### Decision 4: API Architecture

**Options:**
- **REST** ✅ RECOMMENDED for MVP
  - Simple, well-understood
  - Easy to debug
  - Good for CRUD operations

- **GraphQL**
  - Flexible queries, but over-engineering for MVP
  - Adds complexity

- **gRPC**
  - High performance for internal services
  - Overkill for MVP

**Recommendation:** REST for MVP
- Ship fast, iterate quickly
- Can add GraphQL layer later if needed
- Frontend team familiar with REST

**Decision Deadline:** Feb 15, 2026 | **Owner:** CTO

---

#### Decision 5: Monolith vs Microservices

**Options:**
- **Modular Monolith** ✅ RECOMMENDED
  - Single deployment
  - Modules: Indexer, Admin, Curator, Analytics
  - ✅ Faster development
  - ✅ Easier debugging (single codebase)
  - ✅ Lower operational complexity

- **Microservices**
  - Separate services for each module
  - ❌ Distributed debugging nightmares
  - ❌ Network overhead
  - ❌ Overkill for 6-person team

**Recommendation:** Modular Monolith
- "3-person team running microservices is distributed monolith with extra network hops" (backend engineering best practice)
- Extract services later when scaling needs justify it

**Decision Deadline:** Feb 15, 2026 | **Owner:** CTO

---

#### Decision 6: Analytics Tool

**Options:**
- **Mixpanel** (SaaS, paid)
  - ✅ Fast setup (<1 day)
  - ✅ Powerful funnels, cohorts, retention
  - ❌ Cost: $25-100/month depending on volume

- **PostHog** (Self-hosted, free)
  - ✅ Full control, no data sharing
  - ✅ Open source
  - ❌ Complex setup (requires DevOps time)
  - ❌ Maintenance overhead

- **Custom** (PostgreSQL + Metabase)
  - ✅ Maximum flexibility
  - ❌ Highest engineering cost

**Recommendation:** Mixpanel for MVP → PostHog later
- Ship fast with Mixpanel ($25/month)
- Migrate to PostHog when budget allows (Month 6+)

**Decision Deadline:** Feb 20, 2026 | **Owner:** CTO + PM

---

**Architecture Decision Record (ADR)**

Once decisions are made, document in `/docs/adr/001-backend-architecture.md`:

```markdown
# ADR 001: Backend Architecture

## Status: Accepted

## Context
FusionX needs a backend to replace RPC-only architecture for better UX and analytics.

## Decision
- **Framework:** Node.js + TypeScript + NestJS
- **Database:** PostgreSQL + Redis
- **ORM:** Prisma
- **API:** REST
- **Architecture:** Modular Monolith
- **Analytics:** Mixpanel (MVP) → PostHog (later)

## Rationale
- Team skillset (TypeScript familiar)
- Fast iteration (startup speed)
- Simple, cost-effective
- Can scale later

## Consequences
- Single deployment (easier ops)
- PostgreSQL as single source of truth
- May need Go services later for CPU-intensive tasks
```

---

### 1. Smart Contract Audit

**Scope:**
- `ChallengerMarketV2.sol` - Market logic with new payout approval mechanism
- `ChallengerFactoryV2.sol` - Factory with resolver and admin roles
- `ContractRegistry.sol` - Registry for deployed markets

**Audit Firm Options:**
1. **Trail of Bits** ($40-60K, 4-6 weeks) - Premium, thorough
2. **OpenZeppelin** ($30-50K, 3-5 weeks) - Trusted, DeFi-focused
3. **Spearbit** ($35-55K, 4-6 weeks) - Competitive, growing reputation

**Recommendation:** OpenZeppelin ($40K, 4 weeks)
- Strong DeFi expertise
- Familiar with prediction market patterns
- Reasonable timeline and cost

**Process:**
1. Week 1: Code freeze, prepare audit materials
2. Week 2-5: Audit firm reviews code
3. Week 6: Address findings, re-audit critical issues
4. Week 7: Publish audit report

**Deliverables:**
- Audit report with severity ratings (Critical, High, Medium, Low, Informational)
- All Critical and High issues resolved
- Mitigation plan for Medium issues (if any deferred)

### 2. Admin Payout Control (Smart Contract Changes)

**Current Flow:**
```
Curator calls Factory.resolveMarket()
  → Market state = Resolved
  → Users can immediately claim()
```

**New Flow:**
```
Curator calls Factory.resolveMarket()
  → Market state = PendingApproval
Admin calls Factory.approvePayout() (requires 3/5 multisig)
  → Market state = Approved
  → Users can claim()

OR

User calls Market.dispute()
  → Market state = Disputed
Admin investigates, then calls approvePayoutAfterDispute() or rejectPayout()
```

**Contract Changes:**

**ChallengerMarketV2.sol:**
```solidity
enum State {
    Open,
    Resolved,          // NEW: Curator resolved, awaiting admin approval
    PendingApproval,   // NEW: In admin review queue
    Approved,          // NEW: Admin approved, claims unlocked
    Disputed,          // NEW: User disputed, admin investigating
    Rejected,          // NEW: Admin rejected, refunds enabled
    Cancelled
}

// NEW: Admin approval function
function approvePayout() external onlyFactory {
    require(state == State.PendingApproval || state == State.Disputed, "Invalid state");
    state = State.Approved;
    emit PayoutApproved(msg.sender, block.timestamp);
}

// NEW: Dispute mechanism
function dispute(string calldata reason) external {
    require(state == State.PendingApproval, "Can only dispute pending markets");
    require(_bets[msg.sender] > 0, "Only bettors can dispute");
    state = State.Disputed;
    emit MarketDisputed(msg.sender, reason, block.timestamp);
}

// MODIFIED: Claim requires Approved state
function claim() external override nonReentrant {
    require(state == State.Approved, "Market not approved for claims");
    // ... rest of claim logic
}
```

**ChallengerFactoryV2.sol:**
```solidity
// NEW: Admin role (separate from resolver)
mapping(address => bool) public admins;
address public adminMultisig; // 3/5 multisig address

modifier onlyAdmin() {
    require(admins[msg.sender] || msg.sender == adminMultisig, "Not admin");
    _;
}

// NEW: Approve payout
function approvePayout(address market) external onlyAdmin {
    require(isMarket[market], "Invalid market");
    ChallengerMarketV2(market).approvePayout();
    emit PayoutApproved(market, msg.sender);
}

// NEW: Reject payout (refund mode)
function rejectPayout(address market, string calldata reason) external onlyAdmin {
    require(isMarket[market], "Invalid market");
    ChallengerMarketV2(market).rejectPayout(reason);
    emit PayoutRejected(market, msg.sender, reason);
}
```

**Multisig Configuration:**
- **Wallet:** Gnosis Safe on BNB Chain
- **Signers:** 5 co-founders
- **Threshold:** 3/5 signatures required
- **Timelock:** 24 hours for all admin actions (except emergency pause)

### 3. Backend MVP (Modular Monolith)

**Architecture:** Node.js + TypeScript + NestJS + PostgreSQL + Redis

**Modules:**
1. **Indexer Module** - Syncs blockchain events to database
2. **API Module** - REST API for frontend
3. **Analytics Module** - Tracks user events and computes metrics
4. **Admin Module** - Admin panel backend

**Database Schema (PostgreSQL):**

```sql
-- Markets
CREATE TABLE markets (
    id UUID PRIMARY KEY,
    contract_address VARCHAR(42) NOT NULL UNIQUE,
    creator_address VARCHAR(42) NOT NULL,
    statement TEXT NOT NULL,
    collateral DECIMAL(78, 0) NOT NULL,
    odds DECIMAL(78, 18) NOT NULL,
    state VARCHAR(20) NOT NULL,
    outcome VARCHAR(20),
    total_bets DECIMAL(78, 0) DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP,
    approved_at TIMESTAMP,
    INDEX idx_state (state),
    INDEX idx_creator (creator_address)
);

-- Bets
CREATE TABLE bets (
    id UUID PRIMARY KEY,
    market_id UUID REFERENCES markets(id),
    bettor_address VARCHAR(42) NOT NULL,
    amount DECIMAL(78, 0) NOT NULL,
    tx_hash VARCHAR(66) NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    claimed BOOLEAN DEFAULT FALSE,
    claimed_at TIMESTAMP,
    INDEX idx_market (market_id),
    INDEX idx_bettor (bettor_address),
    INDEX idx_tx_hash (tx_hash)
);

-- User Analytics Events
CREATE TABLE user_events (
    id UUID PRIMARY KEY,
    user_address VARCHAR(42) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    event_data JSONB,
    timestamp TIMESTAMP DEFAULT NOW(),
    INDEX idx_user_address (user_address),
    INDEX idx_event_type (event_type),
    INDEX idx_timestamp (timestamp)
);

-- Disputes
CREATE TABLE disputes (
    id UUID PRIMARY KEY,
    market_id UUID REFERENCES markets(id),
    disputer_address VARCHAR(42) NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    resolution TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP,
    INDEX idx_market (market_id),
    INDEX idx_status (status)
);
```

**Indexer Service:**
- Polls BNB RPC every 3 seconds for new blocks
- Processes events: MarketCreated, BetPlaced, MarketResolved, PayoutApproved, Claimed
- Stores events in PostgreSQL
- Publishes real-time updates to Redis pub/sub

**API Endpoints:**
```
GET  /api/markets?state=open&limit=20&offset=0
GET  /api/markets/:id
GET  /api/markets/:id/bets
POST /api/analytics/track (event tracking)
GET  /api/admin/pending-approvals
POST /api/admin/approve-payout
POST /api/admin/reject-payout
GET  /api/admin/disputes
GET  /api/admin/metrics
```

**Caching Strategy (Redis):**
- Market list (state=open): TTL 10 seconds
- Market details: TTL 5 seconds
- User balance: TTL 30 seconds
- Analytics aggregates (TVL, bettor count): TTL 60 seconds

### 4. Analytics Infrastructure

**Tool:** Mixpanel (for MVP, migrate to PostHog self-hosted later)

**Events Tracked:**
1. `wallet_connected` - User connects wallet
2. `market_viewed` - User views market details
3. `bet_placed` - User places bet
4. `bet_claimed` - User claims winnings
5. `curator_market_created` - Curator creates market
6. `admin_payout_approved` - Admin approves payout

**User Properties:**
- `wallet_address` (hashed for privacy)
- `first_seen_at`
- `total_bets_placed`
- `total_markets_created` (if curator)
- `tvl_contributed`

**Metrics Computed:**
- **Time to First Bet:** median time from wallet_connected to first bet_placed
- **D1/D7/D30 Retention:** % of users who return 1/7/30 days after first bet
- **Curator Performance:** markets created, avg bets per market, total volume, dispute rate

**Dashboard (Grafana + Prometheus):**
- Real-time metrics: Active users, TVL, pending approvals
- Indexer health: Sync lag, error rate, RPC provider status
- API performance: Request rate, p95 latency, error rate

---

## Risks & Mitigations

### Risk 1: Audit Finds Critical Vulnerability
**Impact:** Launch delayed 2-4 weeks while fixing
**Probability:** Medium (30%)
**Mitigation:**
- Pre-audit self-review using Slither, Mythril
- Code freeze 1 week before audit starts
- Budget 2 weeks buffer for fixes

### Risk 2: Backend Indexer Falls Behind Chain
**Impact:** Stale data, poor UX, user complaints
**Probability:** Low (10%)
**Mitigation:**
- Monitor sync lag, alert if >10 seconds
- Implement catch-up mode (parallel processing)
- Use multiple RPC providers with failover

### Risk 3: Multisig Signers Unavailable (Travel, Emergency)
**Impact:** Payouts delayed, user frustration
**Probability:** Low (5%)
**Mitigation:**
- 3/5 threshold (requires majority, not all)
- 24h timelock gives buffer for signers to coordinate
- Clear SLA: Payouts approved within 12 hours (p95)

### Risk 4: Analytics Data Privacy Concerns
**Impact:** User backlash, regulatory issues
**Probability:** Low (5%)
**Mitigation:**
- Hash wallet addresses before sending to Mixpanel
- No PII tracked
- Privacy policy clearly states what's tracked

---

## Dependencies

### Blocking (Must complete before Phase 1)
- [ ] Audit findings resolved
- [ ] Multisig wallet configured and tested
- [ ] Backend indexer syncing successfully
- [ ] Analytics tracking verified

### Non-Blocking (Can be done in parallel with Phase 1)
- [ ] Grafana dashboards configured
- [ ] Load testing completed
- [ ] Monitoring alerts configured

---

## Timeline & Milestones

| Week | Milestone | Owner |
|------|-----------|-------|
| 1 (Feb 13-19) | Code freeze, audit materials prepared | SC Dev |
| 2-5 (Feb 20-Mar 19) | Security audit in progress | External Firm |
| 2-3 (Feb 20-Mar 5) | Backend MVP built | CTO |
| 4 (Mar 6-12) | Analytics infrastructure setup | FE Lead |
| 5 (Mar 13-19) | Multisig configured, admin payout tested | SC Dev |
| 6 (Mar 20-26) | Audit findings addressed, re-audit | SC Dev |
| 7 (Mar 27-31) | Final testing, deploy to testnet | Team |

**Target Completion:** March 31, 2026

---

## Success Metrics

**Phase 0 Success = All of:**
- ✅ Audit report published with 0 unresolved Critical/High issues
- ✅ Backend API responding <200ms (p95)
- ✅ Indexer sync lag <5 seconds
- ✅ Admin payout approval flow tested on testnet (10 test markets)
- ✅ Analytics dashboard showing real-time metrics

**Exit Criteria to Phase 1:**
- All P0 success criteria met
- CTO + SC Dev sign-off on security readiness
- 1-week soak test on testnet with no critical bugs

---

## Open Questions

1. **Audit Firm Selection:** OpenZeppelin vs Trail of Bits vs Spearbit?
   - **Decision Needed By:** Feb 15
   - **Owner:** CTO + SC Dev

2. **Backend Database:** Stick with MongoDB + DynamoDB OR consolidate to PostgreSQL?
   - **Decision Needed By:** Feb 18
   - **Owner:** CTO

3. **Analytics Tool:** Mixpanel (paid SaaS) vs PostHog (self-hosted, free)?
   - **Decision Needed By:** Feb 20
   - **Owner:** CTO + PM

4. **Multisig Timelock Duration:** 24 hours OR 48 hours?
   - **Decision Needed By:** Feb 22
   - **Owner:** Co-Founders

---

## Appendix

### A. Audit Checklist (Pre-Audit Self-Review)

Run before sending to audit firm:

```bash
# Slither (static analysis)
slither contracts/src/ --exclude-dependencies

# Mythril (symbolic execution)
myth analyze contracts/src/ChallengerMarketV2.sol --execution-timeout 300

# Solhint (linting)
solhint 'contracts/src/**/*.sol'

# Test coverage
forge coverage
# Target: >90% line coverage
```

**Manual Review:**
- [ ] All external/public functions have access control
- [ ] All state changes follow Checks-Effects-Interactions
- [ ] No floating pragmas (pin Solidity version)
- [ ] All `transfer()` use SafeERC20
- [ ] Events emitted for all state changes
- [ ] ReentrancyGuard on all value-transferring functions
- [ ] No unchecked math without validation
- [ ] Storage layout compatible with proxy upgrades

### B. Backend Infrastructure Cost Estimate

**AWS Services (Monthly):**
- EC2 (t3.medium for backend): $30
- RDS PostgreSQL (db.t3.small): $25
- ElastiCache Redis (cache.t3.micro): $15
- S3 (logs, backups): $5
- CloudWatch (monitoring): $10
**Total:** ~$85/month

**Third-Party:**
- Mixpanel (up to 100K events/month): $25/month
- RPC Provider (Ankr/Alchemy premium): $50/month
**Total:** ~$75/month

**Grand Total:** ~$160/month infrastructure cost for Phase 0-1

Scales to ~$300/month by Phase 2 (higher RPC usage, more EC2 instances).

---

**END OF PRD - PHASE 0**
