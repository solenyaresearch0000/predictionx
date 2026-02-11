import { useAccount } from 'wagmi'
import { Link } from 'react-router-dom'
import { useUserMarkets, useMarketsList } from '../hooks'
import { MarketCard } from '../components'
import { MarketState } from '../config/contracts'

export function MyBetsPage() {
  const { isConnected } = useAccount()
  const { markets: marketAddresses, isLoading: isLoadingAddresses } = useUserMarkets()
  const { markets, isLoading: isLoadingMarkets } = useMarketsList(marketAddresses)

  const isLoading = isLoadingAddresses || isLoadingMarkets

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

  const createdMarkets = markets?.filter((m) => m.state === MarketState.Open) || []
  const resolvedMarkets = markets?.filter((m) => m.state === MarketState.Resolved) || []

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-2">
        My Bets
      </h1>
      <p className="text-[var(--fusionx-text-secondary)] mb-8">
        Markets you've created
      </p>

      {/* Created Markets */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-[var(--fusionx-text)]">
            Active Markets
          </h2>
          <span className="text-sm text-[var(--fusionx-text-secondary)]">
            {createdMarkets.length} markets
          </span>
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
        ) : createdMarkets.length === 0 ? (
          <div className="text-center py-12 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <p className="text-[var(--fusionx-text-secondary)] mb-4">
              You haven't created any markets yet
            </p>
            <Link
              to="/create"
              className="text-[var(--fusionx-primary)] hover:underline"
            >
              Create your first challenge
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {createdMarkets.map((market) => (
              <MarketCard key={market.address} {...market} />
            ))}
          </div>
        )}
      </section>

      {/* Resolved Markets */}
      {resolvedMarkets.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-[var(--fusionx-text)]">
              Resolved Markets
            </h2>
            <span className="text-sm text-[var(--fusionx-text-secondary)]">
              {resolvedMarkets.length} markets
            </span>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {resolvedMarkets.map((market) => (
              <MarketCard key={market.address} {...market} />
            ))}
          </div>
        </section>
      )}

      {/* Info Box */}
      <div className="mt-12 p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-lg">
        <h3 className="font-medium text-[var(--fusionx-text)] mb-2">Note</h3>
        <p className="text-sm text-[var(--fusionx-text-secondary)]">
          This page shows markets you've created. To see markets where you've placed bets,
          you'll need to track those individually or check the market pages directly.
        </p>
      </div>
    </div>
  )
}
