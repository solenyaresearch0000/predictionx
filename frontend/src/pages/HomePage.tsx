import { Link } from 'react-router-dom'
import { useMarkets, useMarketsList } from '../hooks'
import { MarketCard, Faucet } from '../components'
import { MarketState } from '../config/contracts'

export function HomePage() {
  const { markets: marketAddresses, isLoading: isLoadingAddresses } = useMarkets()
  const { markets, isLoading: isLoadingMarkets } = useMarketsList(marketAddresses)

  const isLoading = isLoadingAddresses || isLoadingMarkets
  const openMarkets = markets?.filter((m) => m.state === MarketState.Open) || []
  const resolvedMarkets = markets?.filter((m) => m.state === MarketState.Resolved) || []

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

      {/* Open Markets */}
      <section className="mb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-[var(--fusionx-text)]">
            Open Markets
          </h2>
          <span className="text-sm text-[var(--fusionx-text-secondary)]">
            {openMarkets.length} markets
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
        ) : openMarkets.length === 0 ? (
          <div className="text-center py-12 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <p className="text-[var(--fusionx-text-secondary)] mb-4">
              No open markets yet
            </p>
            <Link
              to="/create"
              className="text-[var(--fusionx-primary)] hover:underline"
            >
              Be the first to create one
            </Link>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {openMarkets.map((market) => (
              <MarketCard key={market.address} {...market} />
            ))}
          </div>
        )}
      </section>

      {/* Resolved Markets */}
      {resolvedMarkets.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-[var(--fusionx-text)]">
              Recently Resolved
            </h2>
            <span className="text-sm text-[var(--fusionx-text-secondary)]">
              {resolvedMarkets.length} markets
            </span>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {resolvedMarkets.slice(0, 6).map((market) => (
              <MarketCard key={market.address} {...market} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
