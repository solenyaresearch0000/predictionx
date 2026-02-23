import { useReadContract, useReadContracts, useAccount } from 'wagmi'
import { type Address } from 'viem'
import { keepPreviousData } from '@tanstack/react-query'
import { challengerFactoryV2Abi, challengerMarketV2Abi } from '../abis'
import { MarketState, isZeroAddress } from '../config/contracts'
import { type MarketData } from './useMarket'
import { useFactoryAddress } from './useContractRegistry'

export function useMarkets() {
  const { address: factoryAddress, isLoading: isLoadingFactory } = useFactoryAddress()

  const { data: marketAddresses, isLoading: isLoadingAddresses, error, refetch } = useReadContract({
    address: factoryAddress,
    abi: challengerFactoryV2Abi,
    functionName: 'getMarkets',
    query: {
      enabled: !isZeroAddress(factoryAddress),
      placeholderData: keepPreviousData,
    },
  })

  return {
    markets: marketAddresses as Address[] | undefined,
    isLoading: isLoadingFactory || isLoadingAddresses,
    error,
    refetch,
  }
}

export function useMarketsCount() {
  const { address: factoryAddress, isLoading: isLoadingFactory } = useFactoryAddress()

  const { data: count, isLoading, error } = useReadContract({
    address: factoryAddress,
    abi: challengerFactoryV2Abi,
    functionName: 'getMarketsCount',
    query: {
      enabled: !isZeroAddress(factoryAddress),
    },
  })

  return {
    count: count as bigint | undefined,
    isLoading: isLoadingFactory || isLoading,
    error,
  }
}

export function useUserMarkets() {
  const { address: userAddress } = useAccount()
  const { address: factoryAddress, isLoading: isLoadingFactory } = useFactoryAddress()

  const { data: marketAddresses, isLoading, error, refetch } = useReadContract({
    address: factoryAddress,
    abi: challengerFactoryV2Abi,
    functionName: 'getUserMarkets',
    args: userAddress ? [userAddress] : undefined,
    query: {
      enabled: !!userAddress && !isZeroAddress(factoryAddress),
    },
  })

  return {
    markets: marketAddresses as Address[] | undefined,
    isLoading: isLoadingFactory || isLoading,
    error,
    refetch,
  }
}

// Number of contract calls per market in useMarketsList
const CALLS_PER_MARKET = 8

// Fetch basic market info for a list of addresses (for market cards)
/** Fetch all markets where the connected user has placed a bet (getBet > 0) */
export function useUserBets() {
  const { address: userAddress } = useAccount()
  const { markets: allMarketAddresses, isLoading: isLoadingAll } = useMarkets()

  // For each market, call getBet(userAddress)
  const betCalls = allMarketAddresses?.map((address) => ({
    address,
    abi: challengerMarketV2Abi,
    functionName: 'getBet' as const,
    args: userAddress ? [userAddress] : undefined,
  })) || []

  const { data: betResults, isLoading: isLoadingBets } = useReadContracts({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: betCalls as any,
    query: {
      enabled: !!userAddress && !!allMarketAddresses && allMarketAddresses.length > 0,
    },
  })

  // Filter to markets where bet > 0, also build a bet-amount map
  const betMarkets: Address[] = []
  const betAmounts: Record<string, bigint> = {}

  if (allMarketAddresses && betResults) {
    for (let i = 0; i < allMarketAddresses.length; i++) {
      const bet = betResults[i]?.result as bigint | undefined
      if (bet && bet > 0n) {
        betMarkets.push(allMarketAddresses[i])
        betAmounts[allMarketAddresses[i].toLowerCase()] = bet
      }
    }
  }

  return {
    markets: betMarkets.length > 0 ? betMarkets : undefined,
    betAmounts,
    isLoading: isLoadingAll || isLoadingBets,
  }
}

export function useMarketsList(addresses: Address[] | undefined) {
  const contractCalls = addresses?.flatMap((address) => [
    { address, abi: challengerMarketV2Abi, functionName: 'statement' as const },         // 0
    { address, abi: challengerMarketV2Abi, functionName: 'creator' as const },           // 1
    { address, abi: challengerMarketV2Abi, functionName: 'collateral' as const },        // 2
    { address, abi: challengerMarketV2Abi, functionName: 'state' as const },             // 3
    { address, abi: challengerMarketV2Abi, functionName: 'odds' as const },              // 4
    { address, abi: challengerMarketV2Abi, functionName: 'totalBets' as const },         // 5
    { address, abi: challengerMarketV2Abi, functionName: 'remainingCapacity' as const }, // 6
    { address, abi: challengerMarketV2Abi, functionName: 'totalPool' as const },         // 7
  ]) || []

  const { data, isLoading, error, refetch } = useReadContracts({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    contracts: contractCalls as any,
    query: {
      enabled: !!addresses && addresses.length > 0,
      placeholderData: keepPreviousData,
    },
  })

  const markets: Partial<MarketData>[] | undefined = data && addresses
    ? addresses.map((address, i) => {
        const offset = i * CALLS_PER_MARKET
        return {
          address,
          statement: data[offset]?.result as string,
          creator: data[offset + 1]?.result as Address,
          collateral: data[offset + 2]?.result as bigint,
          state: data[offset + 3]?.result as MarketState,
          odds: data[offset + 4]?.result as bigint,
          totalBets: data[offset + 5]?.result as bigint,
          remainingCapacity: data[offset + 6]?.result as bigint,
          totalPool: data[offset + 7]?.result as bigint,
        }
      })
    : undefined

  return {
    markets,
    isLoading,
    error,
    refetch,
  }
}
