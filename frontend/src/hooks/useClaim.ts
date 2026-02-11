import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { type Address } from 'viem'
import { challengerMarketV2Abi } from '../abis'

export function useClaim(marketAddress: Address | undefined) {
  const {
    writeContract: claim,
    data: claimHash,
    isPending: isClaiming,
    error: claimError,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: claimHash })

  const handleClaim = async () => {
    if (!marketAddress) return
    claim({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'claim',
      gas: 200_000n,
    })
  }

  return {
    claim: handleClaim,
    isClaiming,
    isConfirming,
    isConfirmed,
    claimError,
    isLoading: isClaiming || isConfirming,
  }
}

export function useRefund(marketAddress: Address | undefined) {
  const {
    writeContract: refund,
    data: refundHash,
    isPending: isRefunding,
    error: refundError,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: refundHash })

  const handleRefund = async () => {
    if (!marketAddress) return
    refund({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'refund',
      gas: 200_000n,
    })
  }

  return {
    refund: handleRefund,
    isRefunding,
    isConfirming,
    isConfirmed,
    refundError,
    isLoading: isRefunding || isConfirming,
  }
}
