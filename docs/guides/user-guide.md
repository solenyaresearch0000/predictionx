# User Guide

## Getting Started

### 1. Connect Your Wallet

Visit the FusionX app and click **"Sign In"** in the top-right corner. You can connect via:
- **Google Sign-In** — creates an embedded Sequence wallet (no extension needed)
- **External Wallet** — Rabby, MetaMask, or any WalletConnect-compatible wallet

### 2. Get Test Tokens

On BSC Testnet, you need:
- **tBNB** for gas fees (get from [BNB Faucet](https://testnet.bnbchain.org/faucet-smart))
- **MockUSDT** for betting (use the in-app faucet)

## Creating a Market

1. Navigate to **Create** in the top menu
2. Fill in:
   - **Statement**: Your prediction claim (e.g., "ETH will be above $5000 by March 2026")
   - **Collateral**: Amount of USDT to stake backing your claim
   - **Odds**: The payout multiplier for challengers (1.01x - 100x)
   - **Start Time** (optional): When betting opens
   - **End Time** (optional): When betting closes
3. Approve the USDT spend and confirm the transaction
4. Your market appears on the home page

### Understanding Odds

The odds you set determine how much challengers win if you're wrong:
- **2.0x odds**: Challenger bets 10 USDT → wins 20 USDT (minus 5% fee on profit)
- **3.0x odds**: Challenger bets 10 USDT → wins 30 USDT (minus 5% fee on profit)

Higher odds attract more challengers but expose more of your collateral.

### Capacity

Your collateral limits how much challengers can bet:
```
Max challenger bets = Collateral / Odds
```
Example: 100 USDT collateral at 2.0x = max 50 USDT in challenger bets.

## Challenging a Market

1. Browse markets on the **Markets** page
2. Click on an open market
3. In the **Betting Panel**, enter the amount you want to bet
4. The panel shows your potential payout after fees
5. Approve and confirm the transaction

You're betting that the creator's statement is **wrong**.

## Claiming Winnings

After a market is resolved and approved:

1. Go to the market page
2. If you won, you'll see a **"Claim"** button with your payout amount
3. Click to claim — tokens transfer to your wallet

### If Creator Wins
- Creator claims collateral + all challenger bets (minus fees)
- Challengers lose their bets

### If Challengers Win
- Each challenger claims `betAmount × odds` minus platform fee on profit
- Creator may receive remaining pool (if any)

## Refunds

If a market is **cancelled** or a payout is **rejected**:
- All participants get full refunds
- Click the **"Claim Refund"** button on the market page

## Viewing Your Activity

- **My Bets** — See all markets where you placed challenger bets
- **My Markets** — See all markets you created
