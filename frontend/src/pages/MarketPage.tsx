import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { useAccount } from 'wagmi'
import { formatUnits, createPublicClient, http } from 'viem'
import { bscTestnet } from 'viem/chains'
import {
  useMarket,
  useUserPosition,
  useClaim,
  useRefund,
  useWithdrawPlatformFees,
  useWithdrawCreatorFees,
  useFactoryAddress,
  useIsAdmin,
  useResolveMarket,
  useCancelMarket,
  useApprovePayout,
  useRejectPayout,
} from '../hooks'
import { BettingPanel, PoolStats } from '../components'
import { MarketState, MarketOutcome } from '../config/contracts'

function StateBadge({ state }: { state: number }) {
  const cfg: Record<number, { label: string; cls: string }> = {
    [MarketState.Open]:            { label: 'Open',             cls: 'bg-[var(--fusionx-success)]/20 text-[var(--fusionx-success)]' },
    [MarketState.PendingApproval]: { label: 'Pending Approval', cls: 'bg-yellow-500/20 text-yellow-400' },
    [MarketState.Approved]:        { label: 'Approved',         cls: 'bg-blue-500/20 text-blue-400' },
    [MarketState.Rejected]:        { label: 'Rejected',         cls: 'bg-red-500/20 text-red-400' },
    [MarketState.Cancelled]:       { label: 'Cancelled',        cls: 'bg-red-500/20 text-red-400' },
    [MarketState.Resolved]:        { label: 'Resolved',         cls: 'bg-blue-500/20 text-blue-400' },
  }
  const { label, cls } = cfg[state] ?? { label: 'Unknown', cls: 'bg-gray-500/20 text-gray-400' }
  return <span className={`px-3 py-1 rounded-lg text-sm font-medium ${cls}`}>{label}</span>
}

export function MarketPage() {
  const { address } = useParams<{ address: string }>()
  const marketAddress = address as `0x${string}` | undefined
  const { address: userAddress } = useAccount()
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectForm, setShowRejectForm] = useState(false)

  const { market, isLoading, error: marketError, refetch } = useMarket(marketAddress)
  const { position, refetch: refetchPosition } = useUserPosition(marketAddress)
  const { address: factoryAddress } = useFactoryAddress()

  const { claim, isClaiming, isConfirming: isClaimConfirming, isConfirmed: isClaimConfirmed } = useClaim(marketAddress)
  const { refund, isRefunding, isConfirming: isRefundConfirming, isConfirmed: isRefundConfirmed } = useRefund(marketAddress)
  const { withdrawPlatformFees, isWithdrawing: isWithdrawingPlatform, isConfirmed: isPlatformFeeConfirmed, withdrawError: platformFeeError } = useWithdrawPlatformFees(marketAddress)
  const { withdrawCreatorFees, isWithdrawing: isWithdrawingCreator, isConfirmed: isCreatorFeeConfirmed, withdrawError: creatorFeeError } = useWithdrawCreatorFees(marketAddress)
  const { isAdmin } = useIsAdmin(factoryAddress)
  const {
    approvePayout,
    isLoading: isApproving,
    isConfirmed: isApproveConfirmed,
    error: approveError,
  } = useApprovePayout(factoryAddress, marketAddress)
  const {
    rejectPayout,
    isLoading: isRejecting,
    isConfirmed: isRejectConfirmed,
    error: rejectError,
  } = useRejectPayout(factoryAddress, marketAddress)
  const {
    resolveMarket,
    isLoading: isResolving,
    isConfirmed: isResolveConfirmed,
    error: resolveError,
  } = useResolveMarket(factoryAddress, marketAddress)
  const {
    cancelMarket,
    isLoading: isCancelling,
    isConfirmed: isCancelConfirmed,
    error: cancelError,
  } = useCancelMarket(factoryAddress, marketAddress)

  // Fetch rejection reason from contract events when market is rejected
  // Use a dedicated client with an RPC that supports eth_getLogs (the default BSC testnet
  // public seed nodes block getLogs with -32005 "limit exceeded")
  const logsClient = useMemo(() => createPublicClient({
    chain: bscTestnet,
    transport: http('https://bsc-testnet-rpc.publicnode.com'),
  }), [])
  const [rejectionReason, setRejectionReason] = useState<string | null>(null)
  useEffect(() => {
    if (!marketAddress || market?.state !== MarketState.Rejected) {
      setRejectionReason(null)
      return
    }
    const fetchReason = async () => {
      try {
        const currentBlock = await logsClient.getBlockNumber()
        const fromBlock = currentBlock > 50000n ? currentBlock - 50000n : 0n
        const logs = await logsClient.getLogs({
          address: marketAddress,
          event: {
            type: 'event',
            name: 'PayoutRejected',
            inputs: [{ name: 'reason', type: 'string', indexed: false }],
          },
          fromBlock,
          toBlock: 'latest',
        })
        if (logs.length > 0) {
          const lastLog = logs[logs.length - 1]
          setRejectionReason((lastLog.args as { reason: string }).reason || null)
        }
      } catch {
        // Silently fail — rejection reason is non-critical
      }
    }
    fetchReason()
  }, [marketAddress, logsClient, market?.state])

  // Refetch on action success
  if (isClaimConfirmed || isRefundConfirmed || isApproveConfirmed || isRejectConfirmed || isResolveConfirmed || isCancelConfirmed || isPlatformFeeConfirmed || isCreatorFeeConfirmed) {
    refetch()
    refetchPosition()
  }

  const isCreator = userAddress && market?.creator &&
    userAddress.toLowerCase() === market.creator.toLowerCase()
  const isFeeRecipient = userAddress && market?.feeRecipient &&
    userAddress.toLowerCase() === market.feeRecipient.toLowerCase()

  const handleBetPlaced = useCallback(() => { refetch(); refetchPosition() }, [refetch, refetchPosition])

  const handleClaim = () => { claim() }
  const handleRefund = () => { refund() }
  const handleApprove = () => { approvePayout() }
  const handleResolve = (outcome: number) => { resolveMarket(outcome) }
  const handleCancel = () => { cancelMarket() }
  const handleReject = () => {
    if (!rejectReason.trim()) return
    rejectPayout(rejectReason.trim())
    setShowRejectForm(false)
    setRejectReason('')
  }
  // Show loading skeleton while fetching (isLoading covers initial fetch; !market && !marketError covers brief pre-fetch render)
  if (isLoading || (!market && !marketError)) {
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

  const isOpen            = market.state === MarketState.Open
  const isPendingApproval = market.state === MarketState.PendingApproval
  const isApproved        = market.state === MarketState.Approved
  const isRejected        = market.state === MarketState.Rejected
  const isCancelled       = market.state === MarketState.Cancelled
  const isLegacyResolved  = market.state === MarketState.Resolved
  const isClaimable       = isApproved || isLegacyResolved
  const isRefundable      = isCancelled || isRejected
  const isSettled         = isClaimable || isRejected || isCancelled

  // Time-based betting window checks
  const nowMs = Date.now()
  const nowSecs = Math.floor(nowMs / 1000)
  const hasEnded = market.endTime > 0n && nowSecs > Number(market.endTime)
  const hasNotStarted = market.startTime > 0n && nowSecs < Number(market.startTime)
  const isBettingOpen = isOpen && !hasEnded && !hasNotStarted

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center flex-wrap gap-3 mb-4">
          <StateBadge state={market.state} />

          {isOpen && hasEnded && (
            <span className="px-3 py-1 rounded-lg text-sm font-medium bg-orange-500/20 text-orange-400">
              Betting Closed
            </span>
          )}

          {isOpen && hasNotStarted && (
            <span className="px-3 py-1 rounded-lg text-sm font-medium bg-blue-500/20 text-blue-400">
              Not Started
            </span>
          )}

          {isSettled && market.outcome !== MarketOutcome.None && (
            <span className={`px-3 py-1 rounded-lg text-sm font-medium ${
              market.outcome === MarketOutcome.CreatorWins
                ? 'bg-[var(--fusionx-success)]/20 text-[var(--fusionx-success)]'
                : 'bg-[var(--fusionx-danger)]/20 text-[var(--fusionx-danger)]'
            }`}>
              {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
            </span>
          )}

          {isCreator && (
            <span className="px-3 py-1 rounded-lg text-sm font-medium bg-[var(--fusionx-primary)]/20 text-[var(--fusionx-primary)]">
              Your Market
            </span>
          )}

          {isAdmin && (
            <span className="px-3 py-1 rounded-lg text-sm font-medium bg-purple-500/20 text-purple-400">
              Admin
            </span>
          )}
        </div>

        <h1 className="text-3xl font-bold text-[var(--fusionx-text)] mb-4">{market.statement}</h1>
        <p className="text-[var(--fusionx-text-secondary)]">
          Created by{' '}
          <span className="font-mono">{market.creator?.slice(0, 6)}...{market.creator?.slice(-4)}</span>
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">

          {/* ── Resolve Panel (for resolvers on Open markets) ── */}
          {isAdmin && isOpen && (
            <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-purple-400 mb-2">Resolve Market</h3>
              <p className="text-sm text-[var(--fusionx-text-secondary)] mb-4">
                {hasEnded
                  ? 'Betting has closed. Declare the outcome for this market.'
                  : 'As a resolver, you can declare the outcome at any time.'}
              </p>

              <div className="flex gap-3 mb-3">
                <button
                  onClick={() => handleResolve(1)}
                  disabled={isResolving}
                  className="flex-1 py-3 bg-[var(--fusionx-success)] hover:bg-green-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isResolving ? 'Resolving...' : 'Creator Wins'}
                </button>
                <button
                  onClick={() => handleResolve(2)}
                  disabled={isResolving}
                  className="flex-1 py-3 bg-[var(--fusionx-danger)] hover:bg-red-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isResolving ? 'Resolving...' : 'Challengers Win'}
                </button>
              </div>

              <button
                onClick={handleCancel}
                disabled={isCancelling}
                className="w-full py-2 bg-[var(--fusionx-bg-input)] hover:bg-[var(--fusionx-border)] text-[var(--fusionx-text-secondary)] font-medium rounded-lg transition-colors disabled:opacity-50 text-sm"
              >
                {isCancelling ? 'Cancelling...' : 'Cancel Market (refund all)'}
              </button>

              {resolveError && (
                <p className="mt-2 text-sm text-[var(--fusionx-danger)]">{(resolveError as Error).message?.slice(0, 150)}</p>
              )}
              {cancelError && (
                <p className="mt-2 text-sm text-[var(--fusionx-danger)]">{(cancelError as Error).message?.slice(0, 150)}</p>
              )}
            </div>
          )}

          {/* ── Admin Panel (approve/reject for PendingApproval) ── */}
          {isAdmin && isPendingApproval && (
            <div className="p-4 bg-purple-500/10 border border-purple-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-purple-400 mb-3">Admin Actions</h3>

              {/* Approve */}
              <button
                onClick={handleApprove}
                disabled={isApproving}
                className="w-full mb-3 py-3 bg-[var(--fusionx-success)] hover:bg-green-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
              >
                {isApproving ? 'Approving...' : '✓ Approve Payout'}
              </button>
              {approveError && (
                <p className="mb-3 text-sm text-[var(--fusionx-danger)]">
                  {(approveError as Error).message?.slice(0, 150)}
                </p>
              )}

              {/* Reject */}
              {!showRejectForm ? (
                <button
                  onClick={() => setShowRejectForm(true)}
                  disabled={isRejecting}
                  className="w-full py-3 bg-[var(--fusionx-danger)]/80 hover:bg-[var(--fusionx-danger)] text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  ✕ Reject Payout
                </button>
              ) : (
                <div className="space-y-2">
                  <textarea
                    value={rejectReason}
                    onChange={e => setRejectReason(e.target.value)}
                    placeholder="Reason for rejection (required)…"
                    rows={3}
                    className="w-full px-3 py-2 bg-[var(--fusionx-bg-input)] border border-[var(--fusionx-border)] rounded-lg text-[var(--fusionx-text)] placeholder-[var(--fusionx-text-secondary)] text-sm resize-none focus:outline-none focus:border-[var(--fusionx-danger)]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleReject}
                      disabled={isRejecting || !rejectReason.trim()}
                      className="flex-1 py-2 bg-[var(--fusionx-danger)] hover:bg-red-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 text-sm"
                    >
                      {isRejecting ? 'Rejecting...' : 'Confirm Rejection'}
                    </button>
                    <button
                      onClick={() => { setShowRejectForm(false); setRejectReason('') }}
                      className="px-4 py-2 bg-[var(--fusionx-bg-input)] text-[var(--fusionx-text-secondary)] rounded-lg text-sm hover:text-[var(--fusionx-text)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                  {rejectError && (
                    <p className="text-sm text-[var(--fusionx-danger)]">{(rejectError as Error).message}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Claim prompt for approved markets when user has no position yet */}
          {isClaimable && position && position.bet === 0n && position.claimable === 0n && !position.hasClaimed && !isCreator && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <p className="text-sm text-[var(--fusionx-text-secondary)]">
                {market.outcome === MarketOutcome.CreatorWins
                  ? 'The creator can claim their collateral. You have no position in this market.'
                  : 'Only challengers with bets can claim winnings. You have no position in this market.'}
              </p>
            </div>
          )}

          {/* ── User Position ── */}
          {(position && (position.bet > 0n || position.claimable > 0n || (isCreator && !position.hasClaimed))) && (() => {
            // Derive win/loss from market outcome, NOT from claimable amount.
            // getClaimableAmount returns 0 both when user lost AND when user already claimed.
            const challengerLost = isClaimable && position.bet > 0n
              && market.outcome === MarketOutcome.CreatorWins
            const challengerWon = isClaimable && position.bet > 0n
              && market.outcome === MarketOutcome.ChallengersWin

            return (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-4">Your Position</h3>
              <div className="grid grid-cols-2 gap-4">
                {/* Challenger bet */}
                {position.bet > 0n && (
                  <div className={`p-3 rounded-lg ${
                    challengerLost
                      ? 'bg-red-500/10 border border-red-500/20'
                      : challengerWon
                        ? 'bg-green-500/10 border border-green-500/20'
                        : 'bg-[var(--fusionx-bg-input)]'
                  }`}>
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">
                      {challengerLost ? 'Challenge Bet (Lost)' : challengerWon ? 'Challenge Bet (Won)' : 'Challenge Bet'}
                    </p>
                    <p className={`text-lg font-medium ${
                      challengerLost ? 'text-red-400 line-through' : challengerWon ? 'text-green-400' : 'text-[var(--fusionx-danger)]'
                    }`}>
                      {parseFloat(formatUnits(position.bet, 18)).toFixed(2)} USDT
                    </p>
                  </div>
                )}
                {/* Creator collateral — always shown for creator */}
                {isCreator && (
                  <div className="p-3 bg-[var(--fusionx-bg-input)] rounded-lg">
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">Your Collateral</p>
                    <p className="text-lg font-medium text-[var(--fusionx-primary)]">
                      {parseFloat(formatUnits(market.collateral, 18)).toFixed(2)} USDT
                    </p>
                  </div>
                )}
                {/* Claimable — show when there's an unclaimed amount */}
                {position.claimable > 0n && (
                  <div className="p-3 bg-[var(--fusionx-primary)]/20 rounded-lg">
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">Claimable Winnings</p>
                    <p className="text-lg font-medium text-[var(--fusionx-primary)]">
                      {parseFloat(formatUnits(position.claimable, 18)).toFixed(2)} USDT
                    </p>
                  </div>
                )}
                {/* Won + already claimed — show the amount they received */}
                {challengerWon && position.hasClaimed && (
                  <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                    <p className="text-xs text-green-400">Winnings Claimed</p>
                    <p className="text-lg font-medium text-green-400">
                      ✓ Claimed
                    </p>
                  </div>
                )}
              </div>

              {/* Loss message for challengers */}
              {challengerLost && !position.hasClaimed && (
                <p className="mt-4 text-sm text-center text-red-400">
                  The creator won this market. Your challenge bet has been forfeited.
                </p>
              )}

              {/* Win message for challengers who already claimed */}
              {challengerWon && position.hasClaimed && (
                <p className="mt-4 text-sm text-center text-green-400">
                  You won this challenge! Winnings have been claimed.
                </p>
              )}

              {/* Claim — Approved or legacy Resolved */}
              {isClaimable && position.claimable > 0n && !position.hasClaimed && (
                <button
                  onClick={handleClaim}
                  disabled={isClaiming || isClaimConfirming}
                  className="mt-4 w-full py-3 bg-[var(--fusionx-success)] hover:bg-green-600 text-white font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isClaiming ? 'Claiming...' : isClaimConfirming ? 'Confirming...' : `Claim ${parseFloat(formatUnits(position.claimable, 18)).toFixed(2)} USDT`}
                </button>
              )}

              {/* Pending — waiting for admin */}
              {isPendingApproval && (
                <p className="mt-4 text-sm text-center text-yellow-400">
                  Awaiting admin approval before payouts
                </p>
              )}

              {/* Creator status on open market */}
              {isCreator && isOpen && (
                <p className="mt-4 text-sm text-center text-[var(--fusionx-text-secondary)]">
                  Your collateral is staked in this market
                </p>
              )}

              {/* Refund — Cancelled or Rejected */}
              {isRefundable && !position.hasClaimed && (position.bet > 0n || isCreator) && (
                <button
                  onClick={handleRefund}
                  disabled={isRefunding || isRefundConfirming}
                  className="mt-4 w-full py-3 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors disabled:opacity-50"
                >
                  {isRefunding ? 'Refunding...' : isRefundConfirming ? 'Confirming...' : isCreator && position.bet === 0n ? `Refund ${parseFloat(formatUnits(market.collateral, 18)).toFixed(2)} USDT Collateral` : 'Claim Refund'}
                </button>
              )}

              {position.hasClaimed && !challengerWon && (
                <p className="mt-4 text-center text-[var(--fusionx-text-secondary)]">Already claimed</p>
              )}
            </div>
            )
          })()}

          {/* ── Betting Panel ── */}
          {isBettingOpen && <BettingPanel market={market} onBetPlaced={handleBetPlaced} />}

          {/* ── Time-based banners ── */}
          {isOpen && hasEnded && (
            <div className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-orange-400 mb-2">Betting Closed</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm">
                The betting window ended on{' '}
                <span className="text-[var(--fusionx-text)] font-medium">
                  {new Date(Number(market.endTime) * 1000).toLocaleString()}
                </span>.
                Waiting for the creator or admin to resolve this market.
              </p>
            </div>
          )}

          {isOpen && hasNotStarted && (
            <div className="p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-blue-400 mb-2">Betting Not Yet Open</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm">
                Betting opens on{' '}
                <span className="text-[var(--fusionx-text)] font-medium">
                  {new Date(Number(market.startTime) * 1000).toLocaleString()}
                </span>.
              </p>
            </div>
          )}

          {/* ── State Info Banners ── */}
          {isPendingApproval && (
            <div className="p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-yellow-400 mb-2">Pending Admin Approval</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm mb-2">
                The resolver declared this market{' '}
                <span className={`font-semibold ${market.outcome === MarketOutcome.CreatorWins ? 'text-[var(--fusionx-success)]' : 'text-[var(--fusionx-danger)]'}`}>
                  {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
                </span>.
                An admin must review and approve before payouts open.
              </p>
            </div>
          )}

          {isApproved && (
            <div className="p-4 bg-[var(--fusionx-success)]/10 border border-[var(--fusionx-success)]/30 rounded-xl">
              <h3 className="text-lg font-semibold text-[var(--fusionx-success)] mb-2">Payout Approved</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm mb-2">
                Admin has approved this resolution:{' '}
                <span className={`font-semibold ${market.outcome === MarketOutcome.CreatorWins ? 'text-[var(--fusionx-success)]' : 'text-[var(--fusionx-danger)]'}`}>
                  {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
                </span>.
                {market.outcome === MarketOutcome.ChallengersWin && (
                  <> Challengers receive {(Number(market.odds) / 1e18).toFixed(2)}x (minus {(Number(market.platformFeeRate) / 1e18 * 100).toFixed(0)}% fee on profit).</>
                )}
              </p>
              <p className="text-[var(--fusionx-text)] text-sm font-medium">
                {market.outcome === MarketOutcome.CreatorWins
                  ? 'The creator can now claim their collateral below.'
                  : 'Challengers can now claim their winnings below.'}
              </p>
            </div>
          )}

          {isLegacyResolved && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-2">Market Resolved</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm">
                Outcome:{' '}
                <span className={`font-semibold ${market.outcome === MarketOutcome.CreatorWins ? 'text-[var(--fusionx-success)]' : 'text-[var(--fusionx-danger)]'}`}>
                  {market.outcome === MarketOutcome.CreatorWins ? 'Creator Wins' : 'Challengers Win'}
                </span>
              </p>
            </div>
          )}

          {isRejected && (
            <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl">
              <h3 className="text-lg font-semibold text-red-400 mb-2">Payout Rejected</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm">
                An admin rejected this resolution. All participants can claim full refunds below.
              </p>
              {rejectionReason && (
                <div className="mt-3 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                  <p className="text-xs text-red-400 font-medium mb-1">Reason:</p>
                  <p className="text-sm text-[var(--fusionx-text)]">{rejectionReason}</p>
                </div>
              )}
            </div>
          )}

          {isCancelled && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-lg font-semibold mb-2">Market Cancelled</h3>
              <p className="text-[var(--fusionx-text-secondary)] text-sm">
                This market has been cancelled. All participants can claim full refunds.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <PoolStats market={market} />

          <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
            <h3 className="text-sm font-semibold text-[var(--fusionx-text-secondary)] mb-3">Contract</h3>
            <a
              href={`https://testnet.bscscan.com/address/${market.address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-mono text-[var(--fusionx-primary)] hover:underline break-all"
            >
              {market.address}
            </a>
          </div>

          {/* Fee Withdrawal — visible to feeRecipient, creator, and admin when fees are pending */}
          {isClaimable && (market.accumulatedPlatformFees > 0n || market.accumulatedCreatorFees > 0n) && (isFeeRecipient || isCreator || isAdmin) && (
            <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
              <h3 className="text-sm font-semibold text-[var(--fusionx-text-secondary)] mb-3">Uncollected Fees</h3>
              {market.accumulatedPlatformFees > 0n && (
                <div className="mb-3">
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-[var(--fusionx-text-secondary)]">Platform Fees</span>
                    <span className="text-[var(--fusionx-text)]">{parseFloat(formatUnits(market.accumulatedPlatformFees, 18)).toFixed(2)} USDT</span>
                  </div>
                  {(isFeeRecipient || isAdmin) ? (
                    <>
                      <button
                        onClick={() => withdrawPlatformFees()}
                        disabled={isWithdrawingPlatform}
                        className="w-full py-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-400 font-medium rounded-lg transition-colors disabled:opacity-50 text-sm"
                      >
                        {isWithdrawingPlatform ? 'Withdrawing...' : 'Withdraw Platform Fees'}
                      </button>
                      {platformFeeError && (
                        <p className="mt-1 text-xs text-red-400">
                          {(platformFeeError as Error).message?.includes('Unauthorized')
                            ? 'Only the fee recipient or admin can withdraw platform fees'
                            : (platformFeeError as Error).message?.slice(0, 150) || 'Transaction failed'}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">
                      Withdrawable by fee recipient ({market.feeRecipient?.slice(0, 6)}...{market.feeRecipient?.slice(-4)})
                    </p>
                  )}
                </div>
              )}
              {market.accumulatedCreatorFees > 0n && (
                <div>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-[var(--fusionx-text-secondary)]">Creator Fees</span>
                    <span className="text-[var(--fusionx-text)]">{parseFloat(formatUnits(market.accumulatedCreatorFees, 18)).toFixed(2)} USDT</span>
                  </div>
                  {isCreator ? (
                    <>
                      <button
                        onClick={() => withdrawCreatorFees()}
                        disabled={isWithdrawingCreator}
                        className="w-full py-2 bg-[var(--fusionx-primary)]/20 hover:bg-[var(--fusionx-primary)]/30 text-[var(--fusionx-primary)] font-medium rounded-lg transition-colors disabled:opacity-50 text-sm"
                      >
                        {isWithdrawingCreator ? 'Withdrawing...' : 'Withdraw Creator Fees'}
                      </button>
                      {creatorFeeError && (
                        <p className="mt-1 text-xs text-red-400">
                          {(creatorFeeError as Error).message?.includes('Unauthorized')
                            ? 'Only the market creator can withdraw creator fees'
                            : (creatorFeeError as Error).message?.slice(0, 150) || 'Transaction failed'}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[var(--fusionx-text-secondary)]">
                      Withdrawable by market creator ({market.creator?.slice(0, 6)}...{market.creator?.slice(-4)})
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
