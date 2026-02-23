import { useReadContracts, useAccount } from 'wagmi'
import { type Address } from 'viem'
import { keepPreviousData } from '@tanstack/react-query'
import { challengerMarketV2Abi, challengerMarketAbi } from '../abis'
import { MarketState, MarketOutcome, WAD } from '../config/contracts'

export interface MarketData {
  address: Address
  creator: Address
  token: Address
  statement: string
  collateral: bigint
  odds: bigint
  state: MarketState
  outcome: MarketOutcome
  totalBets: bigint
  remainingCapacity: bigint
  totalPool: bigint
  platformFeeRate: bigint
  feeRecipient: Address
  resolvedAt: bigint  // timestamp when resolve() was called; 0 for legacy/pre-approval markets
  startTime: bigint   // 0 = no start constraint
  endTime: bigint     // 0 = no end constraint
  accumulatedPlatformFees: bigint
  accumulatedCreatorFees: bigint
}

export interface UserPosition {
  bet: bigint
  claimable: bigint
  hasClaimed: boolean
}

const marketV2Contract = (address: Address) => ({
  address,
  abi: challengerMarketV2Abi,
} as const)

// V1 market contract helper (for fallback calls on pre-upgrade markets)
const marketV1Contract = (address: Address) => ({
  address,
  abi: challengerMarketAbi,
} as const)

export function useMarket(address: Address | undefined) {
  const { data, isLoading, error, refetch } = useReadContracts({
    contracts: address ? [
      { ...marketV2Contract(address), functionName: 'creator' },           // 0
      { ...marketV2Contract(address), functionName: 'token' },             // 1
      { ...marketV2Contract(address), functionName: 'statement' },         // 2
      { ...marketV2Contract(address), functionName: 'collateral' },        // 3
      { ...marketV2Contract(address), functionName: 'odds' },              // 4
      { ...marketV2Contract(address), functionName: 'state' },             // 5
      { ...marketV2Contract(address), functionName: 'outcome' },           // 6
      { ...marketV2Contract(address), functionName: 'totalBets' },         // 7  (V2)
      { ...marketV2Contract(address), functionName: 'remainingCapacity' }, // 8  (V2)
      { ...marketV2Contract(address), functionName: 'totalPool' },         // 9
      { ...marketV2Contract(address), functionName: 'platformFeeRate' },   // 10
      { ...marketV2Contract(address), functionName: 'feeRecipient' },      // 11
      { ...marketV2Contract(address), functionName: 'resolvedAt' },        // 12 (V2 only)
      { ...marketV2Contract(address), functionName: 'startTime' },         // 13 (V2)
      { ...marketV2Contract(address), functionName: 'endTime' },           // 14 (V2)
      { ...marketV2Contract(address), functionName: 'accumulatedPlatformFees' }, // 15 (V2)
      { ...marketV2Contract(address), functionName: 'accumulatedCreatorFees' },  // 16 (V2)
      // V1 fallbacks — only succeed on pre-upgrade markets
      { ...marketV1Contract(address), functionName: 'totalNoBets' },       // 17 (V1 fallback for totalBets)
      { ...marketV1Contract(address), functionName: 'remainingNoCapacity' }, // 18 (V1 fallback for remainingCapacity)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] : [] as any[],
    query: {
      enabled: !!address,
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
      placeholderData: keepPreviousData,
    },
  })

  let market: MarketData | undefined

  if (data && address) {
    // Fields 0-6 and 9-11 must succeed (exist in both V1 and V2)
    const baseCoreOk = [...Array(7).keys(), 9, 10, 11].every(i => data[i]?.status === 'success')
    // For totalBets (7) and remainingCapacity (8): accept V2 OR V1 fallback
    const totalBetsOk = data[7]?.status === 'success' || data[17]?.status === 'success'
    const capacityOk  = data[8]?.status === 'success' || data[18]?.status === 'success'

    if (baseCoreOk && totalBetsOk && capacityOk) {
      market = {
        address,
        creator:           data[0].result as Address,
        token:             data[1].result as Address,
        statement:         data[2].result as string,
        collateral:        data[3].result as bigint,
        odds:              data[4].result as bigint,
        state:             data[5].result as MarketState,
        outcome:           data[6].result as MarketOutcome,
        totalBets:         (data[7]?.status === 'success' ? data[7].result : data[17]?.result) as bigint,
        remainingCapacity: (data[8]?.status === 'success' ? data[8].result : data[18]?.result) as bigint,
        totalPool:         data[9].result as bigint,
        platformFeeRate:   data[10].result as bigint,
        feeRecipient:      data[11].result as Address,
        resolvedAt:        (data[12]?.result as bigint | undefined) ?? 0n,
        startTime:         (data[13]?.result as bigint | undefined) ?? 0n,
        endTime:           (data[14]?.result as bigint | undefined) ?? 0n,
        accumulatedPlatformFees: (data[15]?.result as bigint | undefined) ?? 0n,
        accumulatedCreatorFees:  (data[16]?.result as bigint | undefined) ?? 0n,
      }
    }
  }

  return { market, isLoading, error, refetch }
}

export function useUserPosition(marketAddress: Address | undefined) {
  const { address: userAddress } = useAccount()

  const { data, isLoading, error, refetch } = useReadContracts({
    contracts: marketAddress && userAddress ? [
      { ...marketV2Contract(marketAddress), functionName: 'getBet', args: [userAddress] },              // 0 (V2)
      { ...marketV2Contract(marketAddress), functionName: 'getClaimableAmount', args: [userAddress] },  // 1
      { ...marketV2Contract(marketAddress), functionName: 'hasClaimed', args: [userAddress] },          // 2
      { ...marketV1Contract(marketAddress), functionName: 'noBets', args: [userAddress] },              // 3 (V1 fallback for getBet)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] : [] as any[],
    query: {
      enabled: !!marketAddress && !!userAddress,
      placeholderData: keepPreviousData,
    },
  })

  let position: UserPosition | undefined

  if (data) {
    // V2: getBet (0), fallback to V1: noBets (3)
    const bet = data[0]?.status === 'success'
      ? data[0].result as bigint
      : data[3]?.status === 'success' ? data[3].result as bigint : 0n
    const claimable = data[1]?.status === 'success' ? data[1].result as bigint : 0n
    const claimed = data[2]?.status === 'success' ? data[2].result as boolean : false

    position = { bet, claimable, hasClaimed: claimed }
  }

  return { position, isLoading, error, refetch }
}

// Calculate potential payout for a challenger bet
export function calculatePayout(amount: bigint, odds: bigint, feeRate: bigint): bigint {
  const grossPayout = (amount * odds) / WAD
  const profit = grossPayout - amount
  const fee = (profit * feeRate) / WAD
  return grossPayout - fee
}
