import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { type Address } from 'viem'
import { challengerMarketV2Abi } from '../abis'

export function useDispute(marketAddress: Address | undefined) {
  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract()

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash })

  const dispute = (reason: string) => {
    if (!marketAddress) return
    writeContract({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'dispute',
      args: [reason],
    })
  }

  return {
    dispute,
    isPending,
    isConfirming,
    isConfirmed,
    error,
    reset,
    isLoading: isPending || isConfirming,
  }
}
