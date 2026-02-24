# FusionX Protocol Overview

## What is FusionX?

FusionX is a decentralized prediction market protocol built on BNB Smart Chain. It uses a **Challenger Mode** mechanism where a market creator stakes collateral backing a claim, and other users can challenge that claim at fixed odds.

Unlike traditional prediction markets with continuous order books or AMMs, FusionX uses a simple fixed-odds model: the creator sets the odds, and challengers bet against the creator's statement at those odds.

## How Challenger Mode Works

### 1. Create
A creator stakes collateral (e.g., 100 USDT) and publishes a statement like *"BTC will be above $100k on March 1st"* with fixed odds (e.g., 2.0x).

The creator's collateral backs potential challenger payouts. The maximum total challenger bets is constrained by:

```
maxChallengerBets = collateral / odds
```

For 100 USDT collateral at 2.0x odds, up to 50 USDT in challenger bets can be accepted.

### 2. Challenge
Other users challenge the creator's statement by placing bets. There is no "support" side — only challenges. Each challenger's potential payout is:

```
grossPayout = betAmount × odds
netPayout = grossPayout - platformFee(profit)
```

For a 10 USDT bet at 2.0x odds: gross payout = 20 USDT, profit = 10 USDT, platform fee (5%) = 0.50 USDT, net payout = 19.50 USDT.

### 3. Resolve → Approve → Claim
An authorized **resolver** (admin) declares the outcome: `CreatorWins` or `ChallengersWin`. The resolution then goes through an **approval flow**:

| Step | Who | Action |
|------|-----|--------|
| Resolve | Resolver | Declares outcome, market enters `PendingApproval` |
| Approve | Admin | Reviews and approves, market enters `Approved` |
| Claim | Users | Winners claim their payouts |

Admins can also **reject** a resolution (triggering full refunds) or users can **dispute** during a 4-hour window (currently deactivated in frontend).

## Settlement Logic

### If Creator Wins
- Creator receives: `collateral + totalChallengerBets - platformFee - creatorFee`
- Platform fee: `totalChallengerBets × platformFeeRate`
- Creator fee: `totalChallengerBets × creatorFeeRate`
- Challengers lose their bets

### If Challengers Win
- Each challenger receives: `betAmount × odds - platformFee(profit)`
- Platform fee: `(grossPayout - betAmount) × platformFeeRate` (fee on profit only)
- Creator receives remaining pool after all challenger payouts (may be zero)

### Invariant
`total_tokens_in == total_tokens_out` — every token deposited is accounted for in payouts and fees. This is validated in the test suite.

## Fee Structure

| Fee | Rate | Recipient | When Charged |
|-----|------|-----------|--------------|
| Platform Fee | 5% (configurable, max 10%) | Fee recipient address | On winnings at resolution |
| Creator Fee | 0% default (configurable, max 5%) | Market creator | On challenger bets when creator wins |

Fees accumulate on the market contract and must be explicitly withdrawn by authorized parties.

## Key Participants

| Role | Description |
|------|-------------|
| **Creator** | Stakes collateral, sets statement and odds |
| **Challenger** | Bets against the creator's statement |
| **Resolver** | Authorized admin who declares market outcomes |
| **Fee Recipient** | Address receiving platform fees |
| **Factory Owner** | Can upgrade contracts, manage resolvers and configuration |

## Token Support

Markets use ERC-20 tokens for betting. Tokens must be whitelisted on the factory contract. Currently supported:
- **MockUSDT** (testnet) — 18 decimals

## Chain & Network

| Property | Value |
|----------|-------|
| Chain | BNB Smart Chain |
| Current Deployment | BSC Testnet (Chain ID: 97) |
| Token Standard | ERC-20 |
| Math Precision | WAD (1e18 fixed-point) |
