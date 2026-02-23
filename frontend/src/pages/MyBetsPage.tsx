import { useState } from 'react'
import { useAccount } from 'wagmi'
import { Link } from 'react-router-dom'
import { formatUnits } from 'viem'
import { useUserBets, useMarketsList } from '../hooks'
import { MarketCard } from '../components'
import { MarketState } from '../config/contracts'

const STATE_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: String(MarketState.Open) },
  { label: 'Pending', value: String(MarketState.PendingApproval) },
  { label: 'Approved', value: String(MarketState.Approved) },
  { label: 'Rejected', value: String(MarketState.Rejected) },
  { label: 'Cancelled', value: String(MarketState.Cancelled) },
] as const

type SortKey = 'newest' | 'oldest' | 'pool' | 'bet'

const SORT_OPTIONS: { label: string; value: SortKey }[] = [
  { label: 'Newest', value: 'newest' },
  { label: 'Oldest', value: 'oldest' },
  { label: 'Highest Pool', value: 'pool' },
  { label: 'My Bet Size', value: 'bet' },
]

function BetMarketCard({ market, betAmounts }: { market: Partial<import('../hooks').MarketData>; betAmounts: Record<string, bigint> }) {
  const betAmount = market.address ? betAmounts[market.address.toLowerCase()] : undefined
  return (
    <div className="flex flex-col">
      <MarketCard {...market} />
      {betAmount && (
        <div className="mt-1 px-3 py-1.5 bg-[var(--fusionx-danger)]/10 border border-[var(--fusionx-danger)]/20 rounded-lg text-xs font-semibold text-[var(--fusionx-danger)] text-center">
          Your bet: {parseFloat(formatUnits(betAmount, 18)).toFixed(2)} USDT
        </div>
      )}
    </div>
  )
}

export function MyBetsPage() {
  const { isConnected } = useAccount()
  const { markets: betAddresses, betAmounts, isLoading: isLoadingBets } = useUserBets()
  const { markets, isLoading: isLoadingMarkets } = useMarketsList(betAddresses)
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState<SortKey>('newest')

  const isLoading = isLoadingBets || isLoadingMarkets

  if (!isConnected) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 text-center">
        <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-4">
          My Bets
        </h1>
        <p className="text-[var(--fusionx-text-secondary)]">
          Connect your wallet to view your bets
        </p>
      </div>
    )
  }

  const activeStates = [MarketState.Open, MarketState.PendingApproval] as number[]
  const settledStates = [MarketState.Approved, MarketState.Resolved, MarketState.Rejected, MarketState.Cancelled] as number[]

  const filteredMarkets = filter === 'all'
    ? markets || []
    : markets?.filter((m) => m.state === Number(filter)) || []

  // Sort
  const sortedMarkets = [...filteredMarkets].sort((a, b) => {
    switch (sort) {
      case 'oldest': return 0 // natural order from contract
      case 'newest': return 0 // will reverse below
      case 'pool': return Number((b.totalPool || 0n) - (a.totalPool || 0n))
      case 'bet': {
        const aBet = betAmounts[a.address?.toLowerCase() || ''] || 0n
        const bBet = betAmounts[b.address?.toLowerCase() || ''] || 0n
        return Number(bBet - aBet)
      }
      default: return 0
    }
  })

  // For newest, reverse the natural order
  if (sort === 'newest') sortedMarkets.reverse()

  const activeMarkets = sortedMarkets.filter((m) => m.state !== undefined && activeStates.includes(m.state))
  const settledMarkets = sortedMarkets.filter((m) => m.state !== undefined && settledStates.includes(m.state))
  const totalMarkets = markets?.length ?? 0

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-2">
        My Bets
      </h1>
      <p className="text-[var(--fusionx-text-secondary)] mb-4">
        Markets you've placed challenges on — {isLoading ? '...' : `${totalMarkets} total`}
      </p>

      {/* Filter & Sort controls */}
      {totalMarkets > 0 && (
        <div className="flex flex-wrap items-center gap-4 mb-6">
          {/* Filter pills */}
          <div className="flex flex-wrap gap-2">
            {STATE_FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => setFilter(f.value)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  filter === f.value
                    ? 'bg-[var(--fusionx-primary)] text-black'
                    : 'bg-[var(--fusionx-bg-card)] text-[var(--fusionx-text-secondary)] hover:text-[var(--fusionx-text)] border border-[var(--fusionx-border)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Sort dropdown */}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="px-3 py-1.5 rounded-lg text-sm font-medium bg-[var(--fusionx-bg-card)] text-[var(--fusionx-text-secondary)] border border-[var(--fusionx-border)] focus:outline-none focus:border-[var(--fusionx-primary)]"
          >
            {SORT_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
      )}

      {isLoading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : filteredMarkets.length === 0 ? (
        <div className="text-center py-12 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
          <p className="text-[var(--fusionx-text-secondary)] mb-4">
            {filter === 'all' ? "You haven't placed any bets yet" : 'No bets match this filter'}
          </p>
          {filter === 'all' ? (
            <Link
              to="/"
              className="text-[var(--fusionx-primary)] hover:underline"
            >
              Browse markets to place a challenge
            </Link>
          ) : (
            <button
              onClick={() => setFilter('all')}
              className="text-[var(--fusionx-primary)] hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <>
          {activeMarkets.length > 0 && (
            <section className="mb-10">
              <h2 className="text-sm font-medium text-[var(--fusionx-text-secondary)] uppercase tracking-wider mb-4">
                Active — {activeMarkets.length}
              </h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {activeMarkets.map((market) => (
                  <BetMarketCard key={market.address} market={market} betAmounts={betAmounts} />
                ))}
              </div>
            </section>
          )}

          {settledMarkets.length > 0 && (
            <section>
              <h2 className="text-sm font-medium text-[var(--fusionx-text-secondary)] uppercase tracking-wider mb-4">
                Settled — {settledMarkets.length}
              </h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {settledMarkets.map((market) => (
                  <BetMarketCard key={market.address} market={market} betAmounts={betAmounts} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
