import { useState, useEffect } from 'react'
import { useAccount } from 'wagmi'
import { formatUnits, parseUnits } from 'viem'
import { usePlaceBet, calculatePayout, type MarketData } from '../hooks'

interface BettingPanelProps {
  market: MarketData
  onBetPlaced?: () => void
}

export function BettingPanel({ market, onBetPlaced }: BettingPanelProps) {
  const { isConnected } = useAccount()
  const [amount, setAmount] = useState('')
  const [step, setStep] = useState<'input' | 'approve' | 'bet'>('input')

  const {
    needsApproval,
    approve,
    isApproving,
    isApproveConfirming,
    isApproveConfirmed,
    placeBet,
    isBetting,
    isBetConfirming,
    isBetConfirmed,
    isLoading,
    refetchAllowance,
  } = usePlaceBet(market.address, market.token)

  // Parse amount to bigint
  const amountBigInt = amount ? parseUnits(amount, 18) : 0n

  // Calculate potential payout
  const potentialPayout = calculatePayout(amountBigInt, market.odds, market.platformFeeRate)

  // Check if amount exceeds capacity
  const exceedsCapacity = amountBigInt > market.remainingCapacity

  // Reset after successful bet
  useEffect(() => {
    if (isBetConfirmed) {
      setAmount('')
      setStep('input')
      onBetPlaced?.()
    }
  }, [isBetConfirmed, onBetPlaced])

  // Move to bet step after approval confirmed
  useEffect(() => {
    if (isApproveConfirmed) {
      refetchAllowance()
      setStep('bet')
    }
  }, [isApproveConfirmed, refetchAllowance])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!amountBigInt || exceedsCapacity) return

    if (needsApproval(amountBigInt)) {
      setStep('approve')
      await approve(amountBigInt)
    } else {
      setStep('bet')
      await placeBet(amountBigInt)
    }
  }

  const handlePlaceBet = async () => {
    await placeBet(amountBigInt)
  }

  return (
    <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
      <h3 className="text-lg font-semibold mb-2">Challenge This Statement</h3>
      <p className="text-sm text-[var(--fusionx-text-secondary)] mb-4">
        Bet against the creator at {(Number(market.odds) / 1e18).toFixed(2)}x odds
      </p>

      {/* Amount Input */}
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label className="block text-sm text-[var(--fusionx-text-secondary)] mb-2">
            Challenge Amount
          </label>
          <div className="relative">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              min="0"
              step="0.01"
              className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--fusionx-text-secondary)]">
              USDT
            </span>
          </div>
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            Max: {Number(formatUnits(market.remainingCapacity, 18)).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT
          </p>
          {exceedsCapacity && (
            <p className="text-xs text-[var(--fusionx-danger)] mt-1">
              Exceeds remaining capacity
            </p>
          )}
        </div>

        {/* Potential Payout */}
        {amountBigInt > 0n && (
          <div className="p-3 bg-[var(--fusionx-bg-input)] rounded-lg mb-4">
            <div className="flex justify-between text-sm">
              <span className="text-[var(--fusionx-text-secondary)]">Potential Payout</span>
              <span className="font-medium text-[var(--fusionx-success)]">
                {Number(formatUnits(potentialPayout, 18)).toLocaleString(undefined, { maximumFractionDigits: 2 })} USDT
              </span>
            </div>
            <div className="flex justify-between text-sm mt-1">
              <span className="text-[var(--fusionx-text-secondary)]">Multiplier</span>
              <span className="font-medium">
                {(Number(market.odds) / 1e18).toFixed(2)}x
              </span>
            </div>
          </div>
        )}

        {/* Submit Button */}
        {!isConnected ? (
          <p className="text-center text-[var(--fusionx-text-secondary)] py-3">
            Connect wallet to challenge
          </p>
        ) : step === 'approve' ? (
          <button
            type="button"
            disabled={isApproving || isApproveConfirming}
            onClick={() => approve(amountBigInt)}
            className="w-full py-3 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors disabled:opacity-50"
          >
            {isApproving
              ? 'Approving...'
              : isApproveConfirming
              ? 'Confirming...'
              : 'Approve USDT'}
          </button>
        ) : step === 'bet' ? (
          <button
            type="button"
            disabled={isBetting || isBetConfirming}
            onClick={handlePlaceBet}
            className="w-full py-3 bg-[var(--fusionx-danger)] hover:opacity-90 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
          >
            {isBetting
              ? 'Placing Challenge...'
              : isBetConfirming
              ? 'Confirming...'
              : 'Confirm Challenge'}
          </button>
        ) : (
          <button
            type="submit"
            disabled={!amountBigInt || exceedsCapacity || isLoading}
            className="w-full py-3 bg-[var(--fusionx-danger)] hover:opacity-90 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
          >
            Challenge
          </button>
        )}
      </form>

      {/* Info */}
      <div className="mt-4 p-3 bg-[var(--fusionx-bg-input)] rounded-lg">
        <p className="text-xs text-[var(--fusionx-text-secondary)]">
          You are betting that this statement is FALSE. If correct, you win {(Number(market.odds) / 1e18).toFixed(2)}x your bet (minus {(Number(market.platformFeeRate) / 1e18 * 100).toFixed(0)}% fee on profit).
        </p>
      </div>
    </div>
  )
}
