import { useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { SequenceConnect, useWaasFeeOptions } from '@0xsequence/connect'
import { sequenceConfig } from './config/sequence'
import { Header } from './components'
import { HomePage, CreateMarketPage, MarketPage, MyBetsPage, MyMarketsPage } from './pages'

/**
 * Registers the Sequence WaaS fee confirmation handler.
 * For gas-sponsored transactions the relayer pays fees automatically.
 * This component auto-confirms the first viable fee option so the user
 * doesn't need to manually pick one on testnet.
 *
 * Source: wallets_evm_docs - sequence_erc20_gas_0014
 * confirmPendingFeeOption(id, feeTokenAddress) where feeTokenAddress is
 * token.contractAddress or null for native/sponsored.
 */
function FeeOptionHandler({ children }: { children: React.ReactNode }) {
  const [pendingFeeOption, confirmFeeOption, rejectFeeOption] =
    useWaasFeeOptions()

  useEffect(() => {
    if (!pendingFeeOption) return

    const options = (pendingFeeOption.options || []).filter(Boolean)

    // Find an option with sufficient balance (extended fee option)
    const viable = options.find(
      (o: any) => o?.hasEnoughBalanceForFee === true,
    )
    if (viable) {
      // Use token.contractAddress for ERC20, or null for native/sponsored
      const tokenAddr = (viable as any).token?.contractAddress ?? null
      confirmFeeOption(pendingFeeOption.id, tokenAddr)
    } else if (options.length > 0) {
      // No viable fee option — wallet can't afford gas in any listed token.
      // Confirm with null for sponsored gas. The connector will look for a
      // fee option with contractAddress===null (native BNB). If the user has
      // BNB it works. If not, the relay's gas tank must cover it.
      // If this still fails, add the contract to the Sequence Builder gas
      // sponsorship whitelist so transactions are auto-sponsored.
      console.warn('[FeeOptionHandler] No fee option with sufficient balance — relying on gas tank')
      confirmFeeOption(pendingFeeOption.id, null)
    }
  }, [pendingFeeOption, confirmFeeOption, rejectFeeOption])

  return <>{children}</>
}

function App() {
  return (
    <SequenceConnect config={sequenceConfig}>
      <FeeOptionHandler>
        <BrowserRouter>
          <div className="min-h-screen bg-[var(--fusionx-bg-dark)]">
            <Header />
            <main>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/create" element={<CreateMarketPage />} />
                <Route path="/market/:address" element={<MarketPage />} />
                <Route path="/my-bets" element={<MyBetsPage />} />
                <Route path="/my-markets" element={<MyMarketsPage />} />
              </Routes>
            </main>
          </div>
        </BrowserRouter>
      </FeeOptionHandler>
    </SequenceConnect>
  )
}

export default App
