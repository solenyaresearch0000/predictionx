import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMarkets, useMarketsList } from '../hooks'
import { MarketCard, Faucet } from '../components'
import { MarketState } from '../config/contracts'

const STATE_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Open', value: String(MarketState.Open) },
  { label: 'Pending', value: String(MarketState.PendingApproval) },
  { label: 'Approved', value: String(MarketState.Approved) },
  { label: 'Rejected', value: String(MarketState.Rejected) },
  { label: 'Cancelled', value: String(MarketState.Cancelled) },
] as const

type SortKey = 'newest' | 'oldest' | 'pool' | 'collateral'

const SORT_OPTIONS: { label: string; value: SortKey }[] = [
  { label: 'Newest', value: 'newest' },
  { label: 'Oldest', value: 'oldest' },
  { label: 'Highest Pool', value: 'pool' },
  { label: 'Highest Collateral', value: 'collateral' },
]

export function HomePage() {
  const { markets: marketAddresses, isLoading: isLoadingAddresses } = useMarkets()
  const { markets, isLoading: isLoadingMarkets } = useMarketsList(marketAddresses)
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState<SortKey>('newest')

  const isLoading = isLoadingAddresses || isLoadingMarkets

  const activeStates = [MarketState.Open, MarketState.PendingApproval] as number[]
  const settledStates = [MarketState.Approved, MarketState.Resolved, MarketState.Rejected, MarketState.Cancelled] as number[]

  const filteredMarkets = filter === 'all'
    ? markets || []
    : markets?.filter((m) => m.state === Number(filter)) || []

  // Sort
  const sortedMarkets = [...filteredMarkets].sort((a, b) => {
    switch (sort) {
      case 'oldest': return 0
      case 'newest': return 0
      case 'pool': return Number((b.totalPool || 0n) - (a.totalPool || 0n))
      case 'collateral': return Number((b.collateral || 0n) - (a.collateral || 0n))
      default: return 0
    }
  })

  if (sort === 'newest') sortedMarkets.reverse()

  const activeMarkets = sortedMarkets.filter((m) => m.state !== undefined && activeStates.includes(m.state))
  const settledMarkets = sortedMarkets.filter((m) => m.state !== undefined && settledStates.includes(m.state))
  const allMarkets = markets || []

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Hero Section */}
      <section className="text-center mb-12">
        <h1 className="text-4xl font-bold text-[var(--fusionx-text)] mb-4">
          Challenger Mode
        </h1>
        <p className="text-xl text-[var(--fusionx-text-secondary)] max-w-2xl mx-auto mb-8">
          Create prediction markets with fixed odds. Stake your conviction,
          let others challenge your view, and earn rewards for being right.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            to="/create"
            className="inline-block px-8 py-4 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-xl transition-colors"
          >
            Create a Challenge
          </Link>
        </div>
      </section>

      {/* Testnet Faucet */}
      <section className="mb-12 max-w-md mx-auto">
        <Faucet />
      </section>

      {/* How It Works */}
      <section className="mb-12">
        <h2 className="text-2xl font-bold text-[var(--fusionx-text)] mb-6">
          How It Works
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          <div className="p-6 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <div className="w-10 h-10 bg-[var(--fusionx-primary)]/20 rounded-lg flex items-center justify-center mb-4">
              <span className="text-[var(--fusionx-primary)] font-bold">1</span>
            </div>
            <h3 className="font-semibold text-[var(--fusionx-text)] mb-2">Create</h3>
            <p className="text-sm text-[var(--fusionx-text-secondary)]">
              Stake collateral and set odds for your prediction. Your collateral backs challenger payouts.
            </p>
          </div>
          <div className="p-6 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <div className="w-10 h-10 bg-[var(--fusionx-primary)]/20 rounded-lg flex items-center justify-center mb-4">
              <span className="text-[var(--fusionx-primary)] font-bold">2</span>
            </div>
            <h3 className="font-semibold text-[var(--fusionx-text)] mb-2">Challenge</h3>
            <p className="text-sm text-[var(--fusionx-text-secondary)]">
              Others can challenge your statement at fixed odds. No support betting — pure conviction.
            </p>
          </div>
          <div className="p-6 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <div className="w-10 h-10 bg-[var(--fusionx-primary)]/20 rounded-lg flex items-center justify-center mb-4">
              <span className="text-[var(--fusionx-primary)] font-bold">3</span>
            </div>
            <h3 className="font-semibold text-[var(--fusionx-text)] mb-2">Settle</h3>
            <p className="text-sm text-[var(--fusionx-text-secondary)]">
              When resolved, winners claim their rewards. Challengers win = fixed odds payout. Creator wins = keeps everything.
            </p>
          </div>
        </div>
      </section>

      {/* Markets */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-[var(--fusionx-text)]">
            Markets
          </h2>
          <span className="text-sm text-[var(--fusionx-text-secondary)]">
            {isLoading ? '...' : `${allMarkets.length} ${allMarkets.length === 1 ? 'market' : 'markets'}`}
          </span>
        </div>

        {/* Filter & Sort controls */}
        <div className="flex flex-wrap items-center gap-4 mb-6">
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
              {filter === 'all' ? 'No markets yet' : 'No markets match this filter'}
            </p>
            {filter === 'all' ? (
              <Link
                to="/create"
                className="text-[var(--fusionx-primary)] hover:underline"
              >
                Be the first to create one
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
              <div className="mb-8">
                <h3 className="text-sm font-medium text-[var(--fusionx-text-secondary)] uppercase tracking-wider mb-4">
                  Active — {activeMarkets.length}
                </h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {activeMarkets.map((market) => (
                    <MarketCard key={market.address} {...market} />
                  ))}
                </div>
              </div>
            )}
            {settledMarkets.length > 0 && (
              <div>
                <h3 className="text-sm font-medium text-[var(--fusionx-text-secondary)] uppercase tracking-wider mb-4">
                  Settled — {settledMarkets.length}
                </h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {settledMarkets.map((market) => (
                    <MarketCard key={market.address} {...market} />
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
