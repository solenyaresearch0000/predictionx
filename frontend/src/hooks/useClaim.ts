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

export function useWithdrawPlatformFees(marketAddress: Address | undefined) {
  const {
    writeContract: withdraw,
    data: withdrawHash,
    isPending: isWithdrawing,
    error: withdrawError,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: withdrawHash })

  const handleWithdraw = async () => {
    if (!marketAddress) return
    withdraw({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'withdrawPlatformFees',
    })
  }

  return {
    withdrawPlatformFees: handleWithdraw,
    isWithdrawing,
    isConfirming,
    isConfirmed,
    withdrawError,
  }
}

export function useWithdrawCreatorFees(marketAddress: Address | undefined) {
  const {
    writeContract: withdraw,
    data: withdrawHash,
    isPending: isWithdrawing,
    error: withdrawError,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: withdrawHash })

  const handleWithdraw = async () => {
    if (!marketAddress) return
    withdraw({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'withdrawCreatorFees',
    })
  }

  return {
    withdrawCreatorFees: handleWithdraw,
    isWithdrawing,
    isConfirming,
    isConfirmed,
    withdrawError,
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
