import { useReadContracts, useAccount } from 'wagmi'
import { type Address } from 'viem'
import { challengerMarketV2Abi } from '../abis'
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
}

export interface UserPosition {
  bet: bigint
  claimable: bigint
  hasClaimed: boolean
}

const marketContract = (address: Address) => ({
  address,
  abi: challengerMarketV2Abi,
} as const)

export function useMarket(address: Address | undefined) {
  const { data, isLoading, error, refetch } = useReadContracts({
    contracts: address ? [
      { ...marketContract(address), functionName: 'creator' },           // 0
      { ...marketContract(address), functionName: 'token' },             // 1
      { ...marketContract(address), functionName: 'statement' },         // 2
      { ...marketContract(address), functionName: 'collateral' },        // 3
      { ...marketContract(address), functionName: 'odds' },              // 4
      { ...marketContract(address), functionName: 'state' },             // 5
      { ...marketContract(address), functionName: 'outcome' },           // 6
      { ...marketContract(address), functionName: 'totalBets' },         // 7
      { ...marketContract(address), functionName: 'remainingCapacity' }, // 8
      { ...marketContract(address), functionName: 'totalPool' },         // 9
      { ...marketContract(address), functionName: 'platformFeeRate' },   // 10
      { ...marketContract(address), functionName: 'feeRecipient' },      // 11
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] : [] as any[],
    query: {
      enabled: !!address,
      retry: 3,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
    },
  })

  let market: MarketData | undefined

  if (data && address) {
    const allOk = data.every(d => d?.status === 'success')
    if (allOk) {
      market = {
        address,
        creator: data[0].result as Address,
        token: data[1].result as Address,
        statement: data[2].result as string,
        collateral: data[3].result as bigint,
        odds: data[4].result as bigint,
        state: data[5].result as MarketState,
        outcome: data[6].result as MarketOutcome,
        totalBets: data[7].result as bigint,
        remainingCapacity: data[8].result as bigint,
        totalPool: data[9].result as bigint,
        platformFeeRate: data[10].result as bigint,
        feeRecipient: data[11].result as Address,
      }
    }
  }

  return { market, isLoading, error, refetch }
}

export function useUserPosition(marketAddress: Address | undefined) {
  const { address: userAddress } = useAccount()

  const { data, isLoading, error, refetch } = useReadContracts({
    contracts: marketAddress && userAddress ? [
      { ...marketContract(marketAddress), functionName: 'getBet', args: [userAddress] },              // 0
      { ...marketContract(marketAddress), functionName: 'getClaimableAmount', args: [userAddress] },  // 1
      { ...marketContract(marketAddress), functionName: 'hasClaimed', args: [userAddress] },          // 2
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ] : [] as any[],
    query: {
      enabled: !!marketAddress && !!userAddress,
    },
  })

  let position: UserPosition | undefined

  if (data) {
    const bet = data[0]?.status === 'success' ? data[0].result as bigint : 0n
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
