import { Link } from 'react-router-dom'
import { type Address, formatUnits } from 'viem'
import { MarketState, formatOdds } from '../config/contracts'

export interface MarketCardProps {
  address?: Address
  statement?: string
  creator?: Address
  collateral?: bigint
  odds?: bigint
  state?: MarketState
  totalBets?: bigint
  remainingCapacity?: bigint
  totalPool?: bigint
}

export function MarketCard({
  address,
  statement,
  creator,
  collateral,
  odds,
  state,
  totalBets,
  remainingCapacity,
  totalPool,
}: MarketCardProps) {
  const isOpen = state === MarketState.Open
  const isResolved = state === MarketState.Resolved
  const isCancelled = state === MarketState.Cancelled
  const isPendingApproval = state === MarketState.PendingApproval
  const isApproved = state === MarketState.Approved
  const isRejected = state === MarketState.Rejected

  const pool = totalPool || 0n
  // Max capacity = collateral / odds; capacity used = (max - remaining) / max
  const maxCapacity = collateral && odds && odds > 0n
    ? Number(collateral) * 1e18 / Number(odds)
    : 0
  const capacityUsed = maxCapacity > 0 && remainingCapacity !== undefined
    ? (maxCapacity - Number(remainingCapacity)) / maxCapacity * 100
    : 0

  if (!address) {
    return null
  }

  return (
    <Link
      to={`/market/${address}`}
      className="block p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl hover:border-[var(--fusionx-primary)] transition-colors"
    >
      {/* Status Badge */}
      <div className="flex items-center justify-between mb-3">
        <span
          className={`px-2 py-1 rounded text-xs font-medium ${
            isOpen
              ? 'bg-[var(--fusionx-success)]/20 text-[var(--fusionx-success)]'
              : isApproved || isResolved
              ? 'bg-blue-500/20 text-blue-400'
              : isPendingApproval
              ? 'bg-yellow-500/20 text-yellow-400'
              : isCancelled || isRejected
              ? 'bg-red-500/20 text-red-400'
              : 'bg-gray-500/20 text-gray-400'
          }`}
        >
          {isOpen
            ? 'Open'
            : isPendingApproval
            ? 'Pending Approval'
            : isApproved
            ? 'Approved'
            : isRejected
            ? 'Rejected'
            : isResolved
            ? 'Resolved'
            : isCancelled
            ? 'Cancelled'
            : 'Settled'}
        </span>
        {odds && (
          <span className="text-sm font-medium text-[var(--fusionx-primary)]">
            {formatOdds(odds)} odds
          </span>
        )}
      </div>

      {/* Statement */}
      <h3 className="text-lg font-semibold text-[var(--fusionx-text)] mb-2 line-clamp-2">
        {statement || 'Loading...'}
      </h3>

      {/* Creator */}
      <p className="text-sm text-[var(--fusionx-text-secondary)] mb-4">
        by {creator?.slice(0, 6)}...{creator?.slice(-4)}
      </p>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="p-2 bg-[var(--fusionx-bg-input)] rounded-lg">
          <p className="text-xs text-[var(--fusionx-text-secondary)]">Pool</p>
          <p className="text-sm font-medium">
            {parseFloat(formatUnits(pool, 18)).toFixed(2)}
          </p>
        </div>
        <div className="p-2 bg-[var(--fusionx-bg-input)] rounded-lg">
          <p className="text-xs text-[var(--fusionx-text-secondary)]">Collateral</p>
          <p className="text-sm font-medium text-[var(--fusionx-primary)]">
            {parseFloat(formatUnits(collateral || 0n, 18)).toFixed(2)}
          </p>
        </div>
        <div className="p-2 bg-[var(--fusionx-bg-input)] rounded-lg">
          <p className="text-xs text-[var(--fusionx-text-secondary)]">Challenges</p>
          <p className="text-sm font-medium text-[var(--fusionx-danger)]">
            {parseFloat(formatUnits(totalBets || 0n, 18)).toFixed(2)}
          </p>
        </div>
      </div>

      {/* Capacity Bar */}
      {isOpen && (
        <div className="mt-3">
          <div className="flex justify-between text-xs text-[var(--fusionx-text-secondary)] mb-1">
            <span>Capacity Used</span>
            <span>{capacityUsed.toFixed(1)}%</span>
          </div>
          <div className="h-1.5 bg-[var(--fusionx-bg-input)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--fusionx-primary)] transition-all"
              style={{ width: `${Math.min(capacityUsed, 100)}%` }}
            />
          </div>
        </div>
      )}
    </Link>
  )
}
