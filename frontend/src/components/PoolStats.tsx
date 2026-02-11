import { formatUnits } from 'viem'
import { type MarketData } from '../hooks'
import { formatOdds } from '../config/contracts'

interface PoolStatsProps {
  market: MarketData
}

export function PoolStats({ market }: PoolStatsProps) {
  const capacityUsed = market.collateral > 0n
    ? Number(market.collateral - market.remainingCapacity) / Number(market.collateral) * 100
    : 0

  return (
    <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
      <h3 className="text-lg font-semibold mb-4">Pool Stats</h3>

      <div className="space-y-4">
        {/* Collateral */}
        <div className="flex justify-between">
          <span className="text-[var(--fusionx-text-secondary)]">Creator Collateral</span>
          <span className="font-medium">{formatUnits(market.collateral, 18)} USDT</span>
        </div>

        {/* Odds */}
        <div className="flex justify-between">
          <span className="text-[var(--fusionx-text-secondary)]">Challenge Odds</span>
          <span className="font-medium text-[var(--fusionx-primary)]">
            {formatOdds(market.odds)}
          </span>
        </div>

        {/* Total Challenger Bets */}
        <div className="flex justify-between">
          <span className="text-[var(--fusionx-text-secondary)]">Total Challenges</span>
          <span className="font-medium text-[var(--fusionx-danger)]">
            {formatUnits(market.totalBets, 18)} USDT
          </span>
        </div>

        {/* Total Pool */}
        <div className="flex justify-between pt-2 border-t border-[var(--fusionx-border)]">
          <span className="text-[var(--fusionx-text-secondary)]">Total Pool</span>
          <span className="font-semibold">
            {formatUnits(market.totalPool, 18)} USDT
          </span>
        </div>

        {/* Remaining Capacity */}
        <div>
          <div className="flex justify-between mb-1">
            <span className="text-[var(--fusionx-text-secondary)]">Remaining Capacity</span>
            <span className="font-medium">
              {formatUnits(market.remainingCapacity, 18)} USDT left
            </span>
          </div>
          <div className="h-2 bg-[var(--fusionx-bg-input)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--fusionx-primary)] transition-all"
              style={{ width: `${Math.min(capacityUsed, 100)}%` }}
            />
          </div>
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            {capacityUsed.toFixed(1)}% used
          </p>
        </div>

        {/* Platform Fee */}
        <div className="flex justify-between pt-2 border-t border-[var(--fusionx-border)]">
          <span className="text-[var(--fusionx-text-secondary)]">Platform Fee</span>
          <span className="font-medium">
            {(Number(market.platformFeeRate) / 1e18 * 100).toFixed(1)}%
          </span>
        </div>
      </div>
    </div>
  )
}
