import { useParams } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { formatUnits } from 'viem'
import { useMarket, useUserPosition, useClaim, useRefund } from '../hooks'
import { BettingPanel, PoolStats } from '../components'
import { MarketState, MarketOutcome } from '../config/contracts'

export function MarketPage() {
  const { address } = useParams<{ address: string }>()
  const { address: userAddress } = useAccount()
  const { market, isLoading, error: marketError, refetch } = useMarket(address as `0x${string}` | undefined)
  const { position, refetch: refetchPosition } = useUserPosition(address as `0x${string}` | undefined)
  const { claim, isClaiming, isConfirming: isClaimConfirming } = useClaim(address as `0x${string}` | undefined)
  const { refund, isRefunding, isConfirming: isRefundConfirming } = useRefund(address as `0x${string}` | undefined)

  const isCreator = userAddress && market?.creator && userAddress.toLowerCase() === market.creator.toLowerCase()

  const handleBetPlaced = () => {
    refetch()
    refetchPosition()
  }

  const handleClaim = async () => {
    await claim()
    refetchPosition()
  }

  const handleRefund = async () => {
    await refund()
    refetchPosition()
  }

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="h-64 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl animate-pulse" />
      </div>
    )
  }

  if (!market && marketError) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8 text-center">
        <p className="text-[var(--fusionx-text-secondary)] mb-4">Failed to load market data</p>
        <button
          onClick={() => refetch()}
          className="px-6 py-2 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors"
        >
          Retry
        </button>
      </div>
    )
  }

  if (!market) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-8 text-center">
        <p className="text-[var(--fusionx-text-secondary)]">Market not found</p>
      </div>
    )
  }

  const isOpen = market.state === MarketState.Open
  const isResolved = market.state === MarketState.Resolved
  const isCancelled = market.state === MarketState.Cancelled

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        {/* Status Badge */}
        <div className="flex items-center gap-3 mb-4">
          <span
            className={`px-3 py-1 rounded-lg text-sm font-medium ${
              isOpen
                ? 'bg-[var(--fusionx-success)]/20 text-[var(--fusionx-success)]'
                : isResolved
                ? 'bg-blue-500/20 text-blue-400'
                : isCancelled
                ? 'bg-red-500/20 text-red-400'
                : 'bg-gray-500/20 text-gray-400'
            }`}
          >
            {isOpen ? 'Open' : isResolved ? 'Resolved' : isCancelled ? 'Cancelled' : 'Settled'}
          </span>
          {isResolved && (
            <span
              className={`px-3 py-1 rounded-lg text-sm font-medium ${
                market.outcome === MarketOutcome.CreatorWins
                  ? 'bg-[var(--fusionx-success)]/20 text-[var(--fusionx-success)]'
                  : 'bg-[var(--fusionx-danger)]/20 text-[var(--fusionx-danger)]'
              }`}
            >
              {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
            </span>
          )}
          {isCreator && (
            <span className="px-3 py-1 rounded-lg text-sm font-medium bg-[var(--fusionx-primary)]/20 text-[var(--fusionx-primary)]">
              Your Market
            </span>
          )}
        </div>

        {/* Statement */}
        <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-4">
          {market.statement}
        </h1>

        {/* Creator */}
        <p className="text-[var(--fusionx-text-secondary)]">
          Created by{' '}
          <span className="font-mono">
            {market.creator?.slice(0, 6)}...{market.creator?.slice(-4)}
          </span>
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* User Position */}
          {(position?.bet || position?.claimable) && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-4">Your Position</h3>
              <div className="grid grid-cols-2 gap-4">
                {position.bet > 0n && (
                  <div className="p-3 bg-[var(--fusionx-bg-input)] rounded-lg">
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">Challenge Bet</p>
                    <p className="text-lg font-medium text-[var(--fusionx-danger)]">
                      {formatUnits(position.bet, 18)} USDT
                    </p>
                  </div>
                )}
                {position.claimable > 0n && (
                  <div className="p-3 bg-[var(--fusionx-primary)]/20 rounded-lg">
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">Claimable</p>
                    <p className="text-lg font-medium text-[var(--fusionx-primary)]">
                      {formatUnits(position.claimable, 18)} USDT
                    </p>
                  </div>
                )}
              </div>

              {/* Claim Button */}
              {isResolved && position.claimable > 0n && !position.hasClaimed && (
                <button
                  onClick={handleClaim}
                  disabled={isClaiming || isClaimConfirming}
                  className="mt-4 w-full py-3 bg-[var(--fusionx-success)] hover:bg-green-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isClaiming
                    ? 'Claiming...'
                    : isClaimConfirming
                    ? 'Confirming...'
                    : `Claim ${formatUnits(position.claimable, 18)} USDT`}
                </button>
              )}

              {/* Refund Button */}
              {isCancelled && !position.hasClaimed && position.bet > 0n && (
                <button
                  onClick={handleRefund}
                  disabled={isRefunding || isRefundConfirming}
                  className="mt-4 w-full py-3 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isRefunding
                    ? 'Refunding...'
                    : isRefundConfirming
                    ? 'Confirming...'
                    : 'Claim Refund'}
                </button>
              )}

              {position.hasClaimed && (
                <p className="mt-4 text-center text-[var(--fusionx-text-secondary)]">
                  Already claimed
                </p>
              )}
            </div>
          )}

          {/* Betting Panel (only if open) */}
          {isOpen && <BettingPanel market={market} onBetPlaced={handleBetPlaced} />}

          {/* Resolved Info */}
          {isResolved && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-4">Market Resolved</h3>
              <p className="text-[var(--fusionx-text-secondary)]">
                This market has been resolved:{' '}
                <span
                  className={`font-semibold ${
                    market.outcome === MarketOutcome.CreatorWins
                      ? 'text-[var(--fusionx-success)]'
                      : 'text-[var(--fusionx-danger)]'
                  }`}
                >
                  {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
                </span>
              </p>
              {market.outcome === MarketOutcome.CreatorWins && (
                <p className="mt-2 text-sm text-[var(--fusionx-text-secondary)]">
                  The statement was TRUE. Creator keeps collateral and challenger bets (minus fees).
                </p>
              )}
              {market.outcome === MarketOutcome.ChallengersWin && (
                <p className="mt-2 text-sm text-[var(--fusionx-text-secondary)]">
                  The statement was FALSE. Challengers receive their stake x {(Number(market.odds) / 1e18).toFixed(2)} (minus {(Number(market.platformFeeRate) / 1e18 * 100).toFixed(0)}% fee on profit).
                </p>
              )}
            </div>
          )}

          {/* Cancelled Info */}
          {isCancelled && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-4">Market Cancelled</h3>
              <p className="text-[var(--fusionx-text-secondary)]">
                This market has been cancelled. All participants can claim full refunds.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <PoolStats market={market} />

          {/* Contract Info */}
          <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <h3 className="text-sm font-semibold text-[var(--fusionx-text-secondary)] mb-3">
              Contract
            </h3>
            <a
              href={`https://testnet.bscscan.com/address/${market.address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-mono text-[var(--fusionx-primary)] hover:underline break-all"
            >
              {market.address}
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
