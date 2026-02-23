import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from 'wagmi'
import { type Address } from 'viem'
import { useAccount } from 'wagmi'
import { challengerFactoryV2Abi } from '../abis'

/** Check if the connected wallet is a resolver/admin on the factory */
export function useIsAdmin(factoryAddress: Address | undefined) {
  const { address } = useAccount()

  const { data: isAdmin, isLoading } = useReadContract({
    address: factoryAddress,
    abi: challengerFactoryV2Abi,
    functionName: 'resolvers',
    args: address ? [address] : undefined,
    query: {
      enabled: !!factoryAddress && !!address,
      staleTime: 60_000,
    },
  })

  return { isAdmin: isAdmin as boolean | undefined, isLoading }
}

/** factory.resolveMarket(market, outcome) — resolver declares the outcome */
export function useResolveMarket(factoryAddress: Address | undefined, marketAddress: Address | undefined) {
  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash })

  const resolveMarket = (outcome: number) => {
    if (!factoryAddress || !marketAddress) return
    writeContract({
      address: factoryAddress,
      abi: challengerFactoryV2Abi,
      functionName: 'resolveMarket',
      args: [marketAddress, outcome],
    })
  }

  return {
    resolveMarket,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    reset,
    isLoading: isPending || isConfirming,
  }
}

/** factory.cancelMarket(market) — resolver cancels (refunds everyone) */
export function useCancelMarket(factoryAddress: Address | undefined, marketAddress: Address | undefined) {
  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash })

  const cancelMarket = () => {
    if (!factoryAddress || !marketAddress) return
    writeContract({
      address: factoryAddress,
      abi: challengerFactoryV2Abi,
      functionName: 'cancelMarket',
      args: [marketAddress],
    })
  }

  return {
    cancelMarket,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    reset,
    isLoading: isPending || isConfirming,
  }
}

/** factory.approvePayout(market) — requires 24h timelock from resolvedAt */
export function useApprovePayout(factoryAddress: Address | undefined, marketAddress: Address | undefined) {
  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash })

  const approvePayout = () => {
    if (!factoryAddress || !marketAddress) return
    writeContract({
      address: factoryAddress,
      abi: challengerFactoryV2Abi,
      functionName: 'approvePayout',
      args: [marketAddress],
    })
  }

  return {
    approvePayout,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    reset,
    isLoading: isPending || isConfirming,
  }
}

/** factory.rejectPayout(market, reason) — no timelock, immediate */
export function useRejectPayout(factoryAddress: Address | undefined, marketAddress: Address | undefined) {
  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash })

  const rejectPayout = (reason: string) => {
    if (!factoryAddress || !marketAddress) return
    writeContract({
      address: factoryAddress,
      abi: challengerFactoryV2Abi,
      functionName: 'rejectPayout',
      args: [marketAddress, reason],
    })
  }

  return {
    rejectPayout,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    reset,
    isLoading: isPending || isConfirming,
  }
}
