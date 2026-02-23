# PRD: Phase 1 - Open Beta Readiness

**Product:** FusionX Prediction Market Platform
**Phase:** Open Beta (Month 3)
**Owner:** Product Manager + Frontend Lead
**Status:** Todo
**Priority:** P0 (Revenue Critical)
**Target Date:** April 30, 2026
**Dependencies:** Phase 0 Foundation complete

---

## Problem Statement

FusionX has contracts and backend infrastructure, but **no way for curators to create markets or admins to manage the platform**.

**Current Gaps:**
- No admin interface → Cannot approve payouts, manage templates, or resolve disputes
- No curator interface → Cannot create markets from templates
- No template system → Every market is custom, no standardization
- No dispute management → Users have no recourse if resolution is wrong

**User Impact:**
- **Curators:** Cannot monetize their audience without a simple market creation flow
- **Admins:** Cannot scale platform (manual resolution doesn't work at 100+ markets/day)
- **Bettors:** No trust in fair dispute resolution

**Business Impact:** Without this, we cannot launch open beta → No revenue, no traction, runway burns with no users.

---

## Success Criteria

### North Star Metric
**50 active curators** creating ≥1 market/week with ≥5 bets each

### Phase 1 Success Metrics (End of Month 3)
- [ ] 50 active curators (create ≥1 market in past 7 days)
- [ ] 2,000 unique bettors (placed ≥1 bet)
- [ ] $50,000 TVL
- [ ] Time to first bet <30 seconds (p95)
- [ ] Admin payout approval SLA <12 hours (p95)
- [ ] Dispute resolution SLA <24 hours (p95)
- [ ] Zero security incidents
- [ ] D1 bettor retention ≥30%

### Exit Criteria to Phase 2
- All success metrics met
- 10 curators with >$1K volume each (proves influencer model works)
- <5% dispute rate (proves resolution quality)
- Positive unit economics (platform fees > variable costs)

---

## User Stories

### As an Admin (5 Co-Founders)
- I want to **create market templates** so that curators have standardized, high-quality market formats
- I want to **approve/reject curator applications** so that we maintain quality control
- I want to **approve payouts via multisig** so that disputes are handled fairly
- I want to see **pending approvals in a queue** so that I can process them efficiently
- I want **analytics dashboards** so that I can track platform health

### As a Curator (Esports Influencer)
- I want to **browse approved templates** so that I can quickly create markets
- I want to **fill in market specifics** (teams, players, odds) without writing contracts
- I want to **resolve my markets** and submit outcomes for admin approval
- I want to **earn revenue share** on bets placed in my markets
- I want to see **my performance metrics** (markets created, volume, earnings)

### As a Bettor (Esports Fan)
- I want to **discover markets curated by influencers I trust**
- I want to **place bets quickly** without high gas fees or slow UX
- I want **fair dispute resolution** if I believe a market was resolved incorrectly
- I want to **claim winnings easily** once admin approves payout

---

## Technical Specification

### 0. Bettor Frontend UI (`fusionx.xyz`)

**CRITICAL:** This is the primary user-facing interface. Without this, users cannot place bets!

**Tech Stack:** React 19 + Vite + Sequence SDK + TailwindCSS + shadcn/ui

**Pages:**

#### A. Homepage / Market Discovery
```
┌─────────────────────────────────────────────────┐
│ FusionX - Esports Prediction Markets            │
│ [Connect Wallet]                    [@username ▼]│
├─────────────────────────────────────────────────┤
│ Featured Markets                                 │
│                                                  │
│ 🔥 "Will Team Liquid win IEM Katowice?"         │
│    Created by @esports_king                      │
│    Odds: 1.5x challenger | Pool: $2,340          │
│    [View Market]                                 │
│                                                  │
│ 🎮 "G2 vs FaZe - Map 1 Winner?"                 │
│    Created by @bet_master                        │
│    Odds: 2.0x challenger | Pool: $1,120          │
│    [View Market]                                 │
├─────────────────────────────────────────────────┤
│ Browse by Category:                              │
│ [All] [CS:GO] [Dota 2] [League] [Valorant]      │
│                                                  │
│ Sort by: [Newest ▼]                              │
└─────────────────────────────────────────────────┘
```

**Features:**
- Market cards with preview (statement, curator, odds, pool size)
- Filter by category (CS:GO, Dota 2, League, Valorant)
- Sort options (newest, ending soon, highest volume, best odds)
- Search bar (search market titles/creators)
- Wallet connection (Sequence SDK)

#### B. Market Detail Page
```
┌─────────────────────────────────────────────────┐
│ Will Team Liquid win IEM Katowice 2026?         │
│ Created by @esports_king • Event: Mar 25, 14:00 │
├─────────────────────────────────────────────────┤
│ CREATOR POSITION              │ CHALLENGER ODDS  │
│ Team Liquid WINS              │ 1.5x payout      │
│ Collateral: $1,000            │ if Liquid LOSES  │
├─────────────────────────────────────────────────┤
│ Current Pool: $2,340 (47 bets)                   │
│ Time Remaining: 12 days 8 hours                  │
├─────────────────────────────────────────────────┤
│ PLACE YOUR BET                                   │
│                                                  │
│ Bet Amount (USDT):                               │
│ [___________] [$50] [$100] [$250] [Max]          │
│                                                  │
│ Your Potential Payout: $150 (1.5x)               │
│ Platform Fee (2%): $3                            │
│ Net Payout: $147                                 │
│                                                  │
│ [Place Bet] [Cancel]                             │
├─────────────────────────────────────────────────┤
│ Recent Bets (47 total):                          │
│ • 0x1234...5678 bet $100 • 2 hours ago           │
│ • 0xabcd...ef01 bet $50 • 5 hours ago            │
└─────────────────────────────────────────────────┘
```

**Features:**
- Market info (creator, event details, countdown timer)
- Bet placement form
  - Amount input with quick buttons ($50, $100, $250, Max)
  - Live payout calculator (updates as user types)
  - Fee breakdown (platform fee, net payout)
- Transaction flow: Approve USDT (if first time) → Place bet
- Recent bets feed (privacy: truncated addresses)
- Market resolution info (evidence requirements, dispute period)

#### C. User Dashboard (My Bets)
```
┌─────────────────────────────────────────────────┐
│ My Dashboard                     [@username ▼]   │
├─────────────────────────────────────────────────┤
│ Portfolio Summary                                │
│ • Total Bets Placed: 12                          │
│ • Active Bets: $450 across 5 markets             │
│ • Claimable Winnings: $320                       │
│ • Total Volume: $1,200                           │
├─────────────────────────────────────────────────┤
│ Active Bets (5)                                  │
│                                                  │
│ 1. "Liquid wins IEM?" - $100 bet                 │
│    Status: Live • Ends in 8 days                 │
│    Potential Payout: $150                        │
│                                                  │
│ 2. "G2 vs FaZe?" - $50 bet                       │
│    Status: Pending Admin Approval                │
│    Potential Payout: $100                        │
│    [View] [Dispute]                              │
├─────────────────────────────────────────────────┤
│ Claimable Winnings (2)                           │
│                                                  │
│ 1. "NaVi wins DreamHack?" - Won! $120            │
│    [Claim Now]                                   │
└─────────────────────────────────────────────────┘
```

**Features:**
- Portfolio summary (total bets, active bets, claimable winnings)
- Active bets list with status (Live, Pending Approval, Resolved)
- One-click claim winnings
- Dispute flow (flag incorrect resolutions)
- Transaction history

#### D. Wallet Connection (Sequence SDK)
- Email/social login (Google, Apple)
- Embedded wallet (no extension needed)
- Testnet faucet (100 USDT for first-time users)
- Gas sponsorship (all transactions sponsored)
- Balance display

**User Flow: First Bet**
```
1. User lands on homepage (not connected)
2. Clicks "Connect Wallet" → Sequence modal
3. Signs in with email → Wallet created
4. Gets 100 USDT (testnet faucet)
5. Browses markets → Clicks "View Market"
6. Enters bet amount ($50)
7. Clicks "Place Bet"
8. Sequence SDK: Approve USDT + PlaceBet() (gas sponsored)
9. Bet confirmed → User sees success toast
10. Redirected to "My Dashboard"
```

**Success Criteria:**
- [ ] Time to first bet <30 seconds (p95)
- [ ] Wallet connection works (Sequence SDK)
- [ ] Market discovery functional (browse, filter, search)
- [ ] Bet placement works end-to-end
- [ ] Claim winnings works
- [ ] Dispute flow works
- [ ] Mobile responsive

---

### 1. Admin Panel (Subdomain: `admin.fusionx.xyz`)

**Tech Stack:** React 19 + Vite + Sequence SDK + TailwindCSS + shadcn/ui

**Authentication:**
- Wallet-based auth (only whitelisted admin addresses can access)
- 5 admin wallets (co-founders) stored in smart contract
- Session management via JWT (24h expiry)

**Pages:**

#### A. Dashboard (Home)
```
┌─────────────────────────────────────────────────┐
│ FusionX Admin Panel                              │
├─────────────────────────────────────────────────┤
│ Real-Time Metrics (Refresh every 10s)            │
│ • Active Curators: 52 (↑ 4 vs yesterday)         │
│ • Total Bettors: 2,134 (↑ 187 vs yesterday)      │
│ • TVL: $48,320 (↑ $3,210 vs yesterday)           │
│ • Pending Approvals: 7 markets                   │
│ • Disputed Markets: 2 (⚠️ Urgent)                │
│ • Avg Approval Time: 8.2 hours (Target: <12h)    │
├─────────────────────────────────────────────────┤
│ Quick Actions                                    │
│ [View Pending Approvals] [View Disputes]         │
│ [Create Template] [Manage Curators]              │
├─────────────────────────────────────────────────┤
│ Cohort Retention (Last 30 Days)                  │
│ • D1: 45% │ D7: 28% │ D30: 12%                   │
├─────────────────────────────────────────────────┤
│ Top Curators (by Volume)                         │
│ 1. @esports_king — 12 markets, $8.2K volume     │
│ 2. @bet_master — 9 markets, $6.1K volume        │
│ 3. @prediction_pro — 7 markets, $4.8K volume    │
└─────────────────────────────────────────────────┘
```

#### B. Payout Approval Queue
**List View:**
- Filter: Pending | Disputed | All
- Sort: Oldest first | Highest volume | Most disputed
- Columns: Market ID, Statement, Curator, Outcome, Total Bets, Resolved Date, Age

**Detail View (Click on market):**
```
┌─────────────────────────────────────────────────┐
│ Market: "Will Team Liquid win IEM Katowice?"    │
├─────────────────────────────────────────────────┤
│ Curator: @esports_king                           │
│ Created: Mar 15, 2026                            │
│ Resolved: Mar 20, 2026 (5 days ago)              │
│ Outcome Submitted: YES (Team Liquid Won)         │
│ Total Bets: $2,340 (47 bettors)                  │
│ Disputes: 3 (view details)                       │
├─────────────────────────────────────────────────┤
│ Evidence (provided by curator):                  │
│ - Match result screenshot                        │
│ - Official tournament website link               │
│ - Liquipedia confirmation                        │
├─────────────────────────────────────────────────┤
│ Dispute Reasons:                                 │
│ 1. @user123: "Match was forfeited, not fair"    │
│ 2. @user456: "Technical pause affected outcome"  │
│ 3. @user789: "Rematch scheduled, too early"     │
├─────────────────────────────────────────────────┤
│ Admin Actions:                                   │
│ [Approve Payout] (Requires 3/5 multisig)         │
│ [Reject & Refund] (Requires 3/5 multisig)        │
│ [Request More Info from Curator]                 │
│ [Escalate to Full Team Review]                   │
└─────────────────────────────────────────────────┘
```

**Multisig Integration:**
- Approve/Reject triggers Gnosis Safe transaction
- Shows signer status (0/3, 1/3, 2/3, 3/3)
- Email/Telegram notification to all 5 admins when approval needed
- 24h timelock countdown displayed

#### C. Template Management
**Template List:**
- Active templates | Draft | Deprecated
- Create New Template button

**Template Creator:**
```
┌─────────────────────────────────────────────────┐
│ Create Market Template                           │
├─────────────────────────────────────────────────┤
│ Template Name: [Esports Match Winner]            │
│ Category: [Esports ▼]                            │
│ Sub-Category: [CS:GO ▼]                          │
├─────────────────────────────────────────────────┤
│ Statement Format (Use variables):                │
│ "Will {team_a} defeat {team_b} in {event}?"      │
│                                                  │
│ Variables:                                       │
│ • {team_a} - Text input (required)               │
│ • {team_b} - Text input (required)               │
│ • {event} - Text input (required)                │
│ • {match_date} - Date picker (required)          │
├─────────────────────────────────────────────────┤
│ Default Odds Range:                              │
│ Min: [1.5x] Max: [5.0x]                          │
├─────────────────────────────────────────────────┤
│ Collateral Range:                                │
│ Min: [$100] Max: [$10,000]                       │
├─────────────────────────────────────────────────┤
│ Evidence Requirements for Resolution:            │
│ ☑ Official tournament result link                │
│ ☑ Screenshot of final score                      │
│ ☑ Liquipedia confirmation                        │
├─────────────────────────────────────────────────┤
│ [Save as Draft] [Publish Template]               │
└─────────────────────────────────────────────────┘
```

#### D. Curator Management
**Curator List:**
- Approved | Pending | Banned
- Performance metrics: Markets created, Avg volume, Dispute rate

**Curator Application Review:**
```
Application from @new_influencer:
- Twitter: 25K followers
- Twitch: 10K followers
- Discord: 5K members
- Proposed markets: "CS:GO tournament predictions"
- Sample template filled: [View]

[Approve] [Reject] [Request More Info]
```

**Curator Detail Page:**
```
@esports_king Performance
• Markets Created: 12
• Total Volume: $8,200
• Avg Bets/Market: 6.8
• Dispute Rate: 2.4% (low)
• Revenue Earned: $164 (2% rev share)
• Joined: Mar 1, 2026

Recent Markets:
1. "Will Team Liquid win IEM?" - $2,340 - Approved
2. "G2 vs FaZe map 1 winner?" - $1,120 - Approved
3. "NaVi to win DreamHack?" - $980 - Pending

[Suspend] [Ban] [Adjust Rev Share %]
```

#### E. Analytics Dashboard (Phase 1 MVP)
**Metrics:**
- Daily Active Users (DAU) / Weekly Active Users (WAU)
- TVL over time (chart)
- Curator funnel: Applications → Approved → Active (≥1 market/week)
- Bettor funnel: Wallet Connect → Market View → Bet Placed → Claim
- Time to First Bet (histogram)
- Cohort retention table (D1/D7/D30)

**Implementation:**
- Data fetched from backend `/api/admin/metrics`
- Charts: Recharts library
- Refresh: Manual refresh button (no auto-refresh for MVP)

### 2. Curator Interface (`fusionx.xyz/curate`)

**Tech Stack:** Same as admin panel (shared component library)

**Authentication:**
- Wallet-based auth
- Check if wallet is approved curator (backend API call)
- If not approved, show application form

**Pages:**

#### A. Curator Dashboard
```
┌─────────────────────────────────────────────────┐
│ Welcome, @esports_king                           │
├─────────────────────────────────────────────────┤
│ Your Performance (Last 30 Days)                  │
│ • Markets Created: 12                            │
│ • Total Volume: $8,200                           │
│ • Revenue Earned: $164                           │
│ • Dispute Rate: 2.4%                             │
├─────────────────────────────────────────────────┤
│ [Create New Market]                              │
├─────────────────────────────────────────────────┤
│ Your Markets                                     │
│ Status Filter: [All ▼] [Pending ▼] [Live ▼]     │
│                                                  │
│ 1. "Will Liquid win IEM?" - Live - $2,340       │
│    Resolve Market | View Bets                    │
│                                                  │
│ 2. "G2 vs FaZe map 1?" - Pending Admin          │
│    Awaiting payout approval (8 hours ago)        │
│                                                  │
│ 3. "NaVi DreamHack winner?" - Live - $980        │
│    Resolve Market | View Bets                    │
└─────────────────────────────────────────────────┘
```

#### B. Create Market Flow

**Step 1: Select Template**
```
Choose a template:
☐ Esports Match Winner (CS:GO)
☐ Esports Match Winner (Dota 2)
☐ Esports Tournament Winner
☐ Player Performance (Kills >20?)

[Request New Template]
```

**Step 2: Fill Template Variables**
```
Template: Esports Match Winner (CS:GO)

Team A: [Cloud9          ]
Team B: [Team Liquid     ]
Event:  [IEM Katowice 2026]
Match Date: [Mar 25, 2026 14:00 UTC]

Your Odds (Challenger wins if correct):
[2.5x] (Range: 1.5x - 5.0x)

Your Collateral:
[$1,000] (Range: $100 - $10,000)

Market Title Preview:
"Will Cloud9 defeat Team Liquid in IEM Katowice 2026?"

[Back] [Create Market (Pay Collateral)]
```

**Step 3: Confirm & Pay Collateral**
```
Review Market:
• Statement: "Will Cloud9 defeat Team Liquid in IEM Katowice 2026?"
• Your Collateral: $1,000 USDT
• Challenger Odds: 2.5x
• Platform Fee: 2% of profits
• Your Revenue Share: 1% of bet volume

Transaction:
• Approve USDT: [Approve] (Step 1/2)
• Create Market: [Submit] (Step 2/2)

[Cancel] [Confirm]
```

#### C. Resolve Market Flow
```
Market: "Will Cloud9 defeat Team Liquid in IEM Katowice 2026?"
Match Date: Mar 25, 2026
Status: Event Completed

Select Outcome:
☐ Creator Wins (Cloud9 won)
☐ Challengers Win (Team Liquid won)
☐ Cancel Market (Match didn't happen / forfeit)

Provide Evidence (Required):
• Upload Screenshot: [Choose File]
• Official Result Link: [https://...]
• Additional Notes: [Text area]

[Cancel] [Submit for Admin Approval]
```

### 3. Backend API Updates

**New Endpoints:**

```
# Admin Panel
GET  /api/admin/metrics
GET  /api/admin/pending-approvals?filter=pending|disputed|all
GET  /api/admin/templates
POST /api/admin/templates
PUT  /api/admin/templates/:id
GET  /api/admin/curators?status=approved|pending|banned
POST /api/admin/curators/:id/approve
POST /api/admin/curators/:id/reject
POST /api/admin/markets/:id/approve-payout
POST /api/admin/markets/:id/reject-payout

# Curator Interface
GET  /api/curator/dashboard (auth required)
GET  /api/curator/templates
POST /api/curator/markets (create from template)
POST /api/curator/markets/:id/resolve
GET  /api/curator/markets (own markets)
POST /api/curator/apply (application form)

# Disputes
POST /api/disputes (bettor files dispute)
GET  /api/disputes/:marketId
```

**Database Schema Additions:**

```sql
-- Templates
CREATE TABLE market_templates (
    id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100) NOT NULL,
    statement_format TEXT NOT NULL,
    variables JSONB NOT NULL,
    default_odds_min DECIMAL(78, 18),
    default_odds_max DECIMAL(78, 18),
    collateral_min DECIMAL(78, 0),
    collateral_max DECIMAL(78, 0),
    evidence_requirements JSONB,
    status VARCHAR(20) DEFAULT 'draft',
    created_at TIMESTAMP DEFAULT NOW(),
    created_by VARCHAR(42)
);

-- Curators
CREATE TABLE curators (
    id UUID PRIMARY KEY,
    wallet_address VARCHAR(42) NOT NULL UNIQUE,
    social_handle VARCHAR(100),
    twitter_followers INT,
    twitch_followers INT,
    discord_members INT,
    status VARCHAR(20) DEFAULT 'pending',
    revenue_share_percent DECIMAL(5, 2) DEFAULT 1.00,
    applied_at TIMESTAMP DEFAULT NOW(),
    approved_at TIMESTAMP,
    banned_at TIMESTAMP,
    INDEX idx_wallet (wallet_address),
    INDEX idx_status (status)
);

-- Template Usage (track which curator used which template)
CREATE TABLE market_template_usage (
    market_id UUID REFERENCES markets(id),
    template_id UUID REFERENCES market_templates(id),
    template_variables JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);
```

### 4. Smart Contract Updates

**Minimal Changes (Most logic in backend):**

```solidity
// ChallengerFactoryV2.sol

// Curator whitelist
mapping(address => bool) public approvedCurators;

modifier onlyCurator() {
    require(approvedCurators[msg.sender], "Not approved curator");
    _;
}

// Modified: Only curators can create markets
function createMarket(...) external onlyCurator {
    // existing logic
}
```

**Note:** Template management is entirely backend/frontend. Smart contracts don't need to know about templates.

---

## User Flows

### Flow 1: Admin Approves Payout

```
1. Curator resolves market → State = PendingApproval
2. Backend indexes MarketResolved event
3. Admin visits admin.fusionx.xyz → Connects wallet
4. Admin sees "7 Pending Approvals" notification
5. Admin clicks "View Pending Approvals"
6. Admin filters by "Oldest First"
7. Admin clicks market "Will Liquid win IEM?"
8. Admin reviews:
   - Curator-provided evidence
   - Dispute reasons (if any)
   - Bet distribution (who wins/loses)
9. Admin clicks "Approve Payout"
10. Gnosis Safe modal opens → Admin signs transaction (1/3)
11. Telegram notification sent to other 4 admins
12. Other 2 admins sign within 6 hours (3/3 reached)
13. Timelock countdown: 24 hours
14. After timelock, transaction executes automatically
15. Market state = Approved
16. Bettors can now claim winnings
17. Backend tracks: admin_approval_time = 8 hours (from resolution to 3/3 signatures)
```

### Flow 2: Curator Creates Market

```
1. Curator visits fusionx.xyz/curate
2. Connects wallet → Backend checks if approved curator
3. If approved, sees dashboard
4. Clicks "Create New Market"
5. Selects template: "Esports Match Winner (CS:GO)"
6. Fills variables:
   - Team A: Cloud9
   - Team B: Team Liquid
   - Event: IEM Katowice 2026
   - Match Date: Mar 25, 2026
   - Odds: 2.5x
   - Collateral: $1,000
7. Reviews preview
8. Clicks "Create Market"
9. Sequence SDK triggers 2 transactions:
   - Approve USDT (collateral amount)
   - Factory.createMarket()
10. Gas sponsored by Sequence (whitelisted contracts)
11. Market created on-chain
12. Backend indexes MarketCreated event
13. Market appears in curator's dashboard as "Live"
14. Market visible on main fusionx.xyz homepage
15. Analytics tracks: curator_market_created event
```

### Flow 3: Bettor Disputes Market

```
1. Market resolved by curator: "Creator Wins"
2. Bettor believes outcome is wrong
3. Bettor visits market page → Sees "Dispute" button
4. Clicks "Dispute"
5. Modal: "Why do you believe this outcome is incorrect?"
   - Text area for reason
   - Optional: Upload evidence
6. Bettor submits dispute
7. Backend creates dispute record
8. Market state changes: PendingApproval → Disputed
9. Admin panel shows "⚠️ 1 Disputed Market" alert
10. Admin reviews evidence from both curator and bettor
11. Admin makes decision:
    - If curator correct: Approve payout
    - If bettor correct: Reject payout, enable refunds
    - If unclear: Request more evidence, delay decision
```

---

## Success Metrics (Detailed)

### Leading Indicators (Track Daily)
- **Curator Applications:** Target 10/week
- **Curator Approvals:** Target 5/week (50% approval rate)
- **Markets Created:** Target 20/day by week 4
- **Bets Placed:** Target 100/day by week 4
- **Wallet Connections:** Target 200/day by week 4

### Lagging Indicators (Track Weekly)
- **Active Curators:** Target 50 by end of month
- **Total Bettors:** Target 2,000 by end of month
- **TVL:** Target $50K by end of month
- **Revenue:** Target $1K platform fees by end of month

### Quality Metrics
- **Dispute Rate:** <5% (disputes / total markets)
- **Admin Approval SLA:** <12 hours (p95)
- **Time to First Bet:** <30 seconds (p95)
- **D1 Retention:** >30%
- **Curator Quality:** >50% of curators create ≥2 markets

### Failure Signals (Circuit Breakers)
- Dispute rate >20% → Pause curator approvals, review quality
- Admin approval time >24h → Add more admin capacity or automate
- D1 retention <15% → UX is broken, investigate immediately
- TVL declining week-over-week → Confidence crisis, investigate

---

## Risks & Mitigations

### Risk 1: Curator Cold Start Problem
**Impact:** Can't get 50 curators → No supply → Bettors leave
**Probability:** Medium (40%)
**Mitigation:**
- Pre-launch outreach to 100 esports influencers (CMO)
- 2x revenue share for first 50 curators (limited time)
- White-glove onboarding (1:1 calls, co-create first market)
- Fallback: Admins create "house markets" to seed supply

### Risk 2: Dispute Rate Too High (>20%)
**Impact:** Admin overhead unsustainable, platform reputation damaged
**Probability:** Low (20%)
**Mitigation:**
- Clear evidence requirements in templates
- Curator training on proper resolution
- Penalize curators with high dispute rates (lower rev share, suspend)
- Build reputation system (Phase 2) to surface high-quality curators

### Risk 3: Admin Approval Bottleneck
**Impact:** Payouts delayed >24h → User frustration → Churn
**Probability:** Medium (30%)
**Mitigation:**
- SLA monitoring with alerts
- Rotate on-call admin (1 admin responsible per day)
- Automate low-risk approvals (e.g., markets with 0 disputes, <$500 volume)
- Phase 2: Decentralized oracle (UMA, Chainlink) for automation

### Risk 4: Curator Quality Issues (Spam, Low-Effort Markets)
**Impact:** Bettor UX degrades, platform reputation suffers
**Probability:** Medium (35%)
**Mitigation:**
- Manual approval process (not open signup)
- Performance-based reputation (show dispute rate, volume)
- Ban curators with >10% dispute rate
- User reviews/ratings on curators (Phase 2)

---

## Open Questions

1. **Revenue Share %:** 1% for curators, 2% platform fee?
   - **Decision Needed By:** Mar 15
   - **Owner:** PM + CFO

2. **Curator Vetting Process:** Manual review OR automated (follower count threshold)?
   - **Decision Needed By:** Mar 18
   - **Owner:** PM + CMO

3. **Multisig Timelock:** 24h OR 48h delay?
   - **Decision Needed By:** Mar 20
   - **Owner:** Co-Founders

4. **Admin On-Call Rotation:** Who covers weekends?
   - **Decision Needed By:** Mar 25
   - **Owner:** Co-Founders

---

## Timeline & Milestones

| Week | Milestone | Owner |
|------|-----------|-------|
| 1 (Apr 1-7) | Admin panel UI built | FE Team |
| 2 (Apr 8-14) | Curator interface UI built | FE Team |
| 2 (Apr 8-14) | Backend APIs implemented | CTO |
| 3 (Apr 15-21) | Template system working | FE + BE |
| 3 (Apr 15-21) | Multisig integration tested | SC Dev |
| 4 (Apr 22-28) | End-to-end testing on testnet | Team |
| 4 (Apr 22-28) | First 10 curators onboarded | CMO |
| 5 (Apr 29-30) | Deploy to mainnet | CTO |
| 5 (Apr 29-30) | **Open Beta Launch** 🎉 | Team |

**Target Launch:** April 30, 2026

---

**END OF PRD - PHASE 1**
