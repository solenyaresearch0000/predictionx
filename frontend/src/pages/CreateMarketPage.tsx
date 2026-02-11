import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { parseUnits, type Address } from 'viem'
import { useCreateMarket } from '../hooks'
import { parseOdds, WAD } from '../config/contracts'

export function CreateMarketPage() {
  const navigate = useNavigate()
  const { isConnected } = useAccount()
  const [statement, setStatement] = useState('')
  const [collateral, setCollateral] = useState('')
  const [odds, setOdds] = useState('1.5')
  const [step, setStep] = useState<'input' | 'approve' | 'create'>('input')

  const {
    needsApproval,
    approve,
    isApproving,
    isApproveConfirming,
    isApproveConfirmed,
    approveError,
    createMarket,
    isCreating,
    isCreateConfirming,
    isCreateConfirmed,
    createError,
    isLoading,
    refetchAllowance,
    defaultTokenAddress,
    hasValidFactory,
    hasValidToken,
  } = useCreateMarket()

  // Parse inputs
  const collateralBigInt = collateral ? parseUnits(collateral, 18) : 0n
  const oddsBigInt = parseOdds(odds)

  // Validate inputs
  const isOddsValid = oddsBigInt >= parseOdds('1.01') && oddsBigInt <= parseOdds('10')
  const isValid = statement.length > 0 && collateralBigInt > 0n && isOddsValid

  // Calculate max NO capacity
  const maxNoCapacity = collateralBigInt > 0n && oddsBigInt > 0n
    ? (collateralBigInt * WAD) / oddsBigInt
    : 0n

  // Navigate to market after creation
  useEffect(() => {
    if (isCreateConfirmed) {
      // In production, we'd get the market address from the transaction receipt
      navigate('/')
    }
  }, [isCreateConfirmed, navigate])

  // Move to create step after approval
  useEffect(() => {
    if (isApproveConfirmed) {
      refetchAllowance()
      setStep('create')
    }
  }, [isApproveConfirmed, refetchAllowance])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid || !hasValidFactory || !hasValidToken || !defaultTokenAddress) return

    if (needsApproval(collateralBigInt)) {
      setStep('approve')
      await approve(collateralBigInt)
    } else {
      setStep('create')
      await createMarket(
        defaultTokenAddress as Address,
        statement,
        collateralBigInt,
        oddsBigInt
      )
    }
  }

  const handleCreate = async () => {
    if (!defaultTokenAddress) return
    await createMarket(
      defaultTokenAddress as Address,
      statement,
      collateralBigInt,
      oddsBigInt
    )
  }

  // Check for config errors
  const hasConfigError = !hasValidFactory || !hasValidToken

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-2">
        Create a Challenge
      </h1>
      <p className="text-[var(--fusionx-text-secondary)] mb-8">
        Stake your conviction and let others challenge your prediction
      </p>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Statement */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Prediction Statement
          </label>
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="e.g., Bitcoin will reach $100k by end of 2024"
            rows={3}
            className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] placeholder-[var(--fusionx-text-secondary)] focus:outline-none focus:border-[var(--fusionx-primary)]"
          />
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            Make it specific and verifiable
          </p>
        </div>

        {/* Collateral */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Collateral Amount
          </label>
          <div className="relative">
            <input
              type="number"
              value={collateral}
              onChange={(e) => setCollateral(e.target.value)}
              placeholder="1000"
              min="0"
              step="0.01"
              className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--fusionx-text-secondary)]">
              USDT
            </span>
          </div>
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            This is the maximum amount NO bettors can win against you
          </p>
        </div>

        {/* Odds */}
        <div>
          <label className="block text-sm font-medium text-[var(--fusionx-text)] mb-2">
            Odds for NO Bettors
          </label>
          <div className="relative">
            <input
              type="number"
              value={odds}
              onChange={(e) => setOdds(e.target.value)}
              placeholder="1.5"
              min="1.01"
              max="10"
              step="0.01"
              className="w-full px-4 py-3 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] focus:outline-none focus:border-[var(--fusionx-primary)]"
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--fusionx-text-secondary)]">
              x
            </span>
          </div>
          {!isOddsValid && odds && (
            <p className="text-xs text-[var(--fusionx-danger)] mt-1">
              Odds must be between 1.01x and 10x
            </p>
          )}
          <p className="text-xs text-[var(--fusionx-text-secondary)] mt-1">
            Higher odds = more attractive for challengers, but higher risk for you
          </p>
        </div>

        {/* Preview */}
        {isValid && (
          <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-lg">
            <h3 className="font-medium text-[var(--fusionx-text)] mb-3">Preview</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">Your Collateral</span>
                <span>{collateral} USDT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">NO Odds</span>
                <span className="text-[var(--fusionx-primary)]">{odds}x</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--fusionx-text-secondary)]">Max NO Capacity</span>
                <span>{(Number(maxNoCapacity) / 1e18).toFixed(2)} USDT</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--fusionx-border)]">
                <span className="text-[var(--fusionx-text-secondary)]">Platform Fee</span>
                <span>5% on winnings</span>
              </div>
            </div>
          </div>
        )}

        {/* Config Error */}
        {hasConfigError && (
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
            <p className="text-sm text-red-400 font-medium mb-2">Configuration Error</p>
            <p className="text-xs text-red-400/80">
              {!hasValidFactory && 'Missing VITE_FACTORY_ADDRESS in .env. '}
              {!hasValidToken && 'Missing VITE_USDT_ADDRESS in .env.'}
            </p>
          </div>
        )}

        {/* Submit */}
        {!isConnected ? (
          <p className="text-center text-[var(--fusionx-text-secondary)] py-3">
            Connect wallet to create market
          </p>
        ) : step === 'approve' ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled={isApproving || isApproveConfirming || hasConfigError}
              onClick={() => approve(collateralBigInt)}
              className="w-full py-4 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-xl transition-colors disabled:opacity-50"
            >
              {isApproving
                ? 'Approving...'
                : isApproveConfirming
                ? 'Confirming...'
                : 'Approve USDT'}
            </button>
            {approveError && (
              <p className="text-xs text-red-400 text-center">
                Error: {approveError.message.slice(0, 100)}
              </p>
            )}
          </div>
        ) : step === 'create' ? (
          <div className="space-y-2">
            <button
              type="button"
              disabled={isCreating || isCreateConfirming || hasConfigError}
              onClick={handleCreate}
              className="w-full py-4 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-xl transition-colors disabled:opacity-50"
            >
              {isCreating
                ? 'Creating...'
                : isCreateConfirming
                ? 'Confirming...'
                : 'Create Market'}
            </button>
            {createError && (
              <p className="text-xs text-red-400 text-center">
                Error: {createError.message.slice(0, 100)}
              </p>
            )}
          </div>
        ) : (
          <button
            type="submit"
            disabled={!isValid || isLoading || hasConfigError}
            className="w-full py-4 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-xl transition-colors disabled:opacity-50"
          >
            Create Challenge
          </button>
        )}
      </form>

      {/* Info Box */}
      <div className="mt-8 p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-lg">
        <h3 className="font-medium text-[var(--fusionx-text)] mb-2">How it works</h3>
        <ul className="text-sm text-[var(--fusionx-text-secondary)] space-y-1">
          <li>• Your collateral backs the NO bettors' potential winnings</li>
          <li>• If your prediction is correct (YES), you keep your collateral + share of NO bets</li>
          <li>• If wrong (NO), NO bettors get their stake × odds from your collateral</li>
          <li>• YES bettors support you and share winnings proportionally</li>
        </ul>
      </div>
    </div>
  )
}
