import { useWriteContract, useWaitForTransactionReceipt, useReadContract, useAccount } from 'wagmi'
import { type Address } from 'viem'
import { keepPreviousData } from '@tanstack/react-query'
import { challengerMarketV2Abi, erc20Abi } from '../abis'

export function usePlaceBet(marketAddress: Address | undefined, tokenAddress: Address | undefined) {
  const { address: userAddress } = useAccount()

  // Check current allowance
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: tokenAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: userAddress && marketAddress ? [userAddress, marketAddress] : undefined,
    query: {
      enabled: !!userAddress && !!marketAddress && !!tokenAddress,
      placeholderData: keepPreviousData,
    },
  })

  // Check user's token balance
  const { data: balance } = useReadContract({
    address: tokenAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: userAddress ? [userAddress] : undefined,
    query: {
      enabled: !!userAddress && !!tokenAddress,
      placeholderData: keepPreviousData,
    },
  })

  // Approve token
  const {
    writeContract: approve,
    data: approveHash,
    isPending: isApproving,
    error: approveError,
  } = useWriteContract()

  const { isLoading: isApproveConfirming, isSuccess: isApproveConfirmed } =
    useWaitForTransactionReceipt({ hash: approveHash })

  // Place bet
  const {
    writeContract: placeBet,
    data: betHash,
    isPending: isBetting,
    error: betError,
  } = useWriteContract()

  const { isLoading: isBetConfirming, isSuccess: isBetConfirmed } =
    useWaitForTransactionReceipt({ hash: betHash })

  const MAX_UINT256 = 2n ** 256n - 1n

  const handleApprove = async (_amount: bigint) => {
    if (!tokenAddress || !marketAddress) return
    approve({
      address: tokenAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [marketAddress, MAX_UINT256],
    })
  }

  const handlePlaceBet = async (amount: bigint) => {
    if (!marketAddress) return
    placeBet({
      address: marketAddress,
      abi: challengerMarketV2Abi,
      functionName: 'placeBet',
      args: [amount],
    })
  }

  const needsApproval = (amount: bigint): boolean => {
    if (!allowance) return true
    return allowance < amount
  }

  return {
    // Balance
    balance,
    // Allowance
    allowance,
    needsApproval,
    refetchAllowance,
    // Approve
    approve: handleApprove,
    isApproving,
    isApproveConfirming,
    isApproveConfirmed,
    approveError,
    // Place bet
    placeBet: handlePlaceBet,
    isBetting,
    isBetConfirming,
    isBetConfirmed,
    betError,
    // Combined loading state
    isLoading: isApproving || isApproveConfirming || isBetting || isBetConfirming,
  }
}
