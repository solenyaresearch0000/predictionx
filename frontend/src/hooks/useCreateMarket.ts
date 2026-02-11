import { useWriteContract, useWaitForTransactionReceipt, useReadContract, useAccount } from 'wagmi'
import { type Address } from 'viem'
import { challengerFactoryV2Abi, erc20Abi } from '../abis'
import { isZeroAddress, contracts } from '../config/contracts'
import { useFactoryAddress, useDefaultTokenAddress } from './useContractRegistry'

export function useCreateMarket() {
  const { address: userAddress } = useAccount()
  const { address: factoryAddress, isLoading: isLoadingFactory } = useFactoryAddress()
  const { address: defaultTokenAddress, isLoading: isLoadingToken } = useDefaultTokenAddress()

  // Use fallback addresses directly if registry lookup fails
  const effectiveFactoryAddress = !isZeroAddress(factoryAddress) ? factoryAddress : contracts.factory
  const effectiveTokenAddress = !isZeroAddress(defaultTokenAddress) ? defaultTokenAddress : contracts.defaultToken

  const hasValidFactory = !isZeroAddress(effectiveFactoryAddress)
  const hasValidToken = !isZeroAddress(effectiveTokenAddress)

  // Check current allowance
  const { data: allowance, refetch: refetchAllowance } = useReadContract({
    address: effectiveTokenAddress,
    abi: erc20Abi,
    functionName: 'allowance',
    args: userAddress && effectiveFactoryAddress ? [userAddress, effectiveFactoryAddress] : undefined,
    query: {
      enabled: !!userAddress && hasValidFactory && hasValidToken,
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

  // Create market
  const {
    writeContract: createMarket,
    data: createHash,
    isPending: isCreating,
    error: createError,
  } = useWriteContract()

  const { isLoading: isCreateConfirming, isSuccess: isCreateConfirmed } =
    useWaitForTransactionReceipt({ hash: createHash })

  const handleApprove = async (amount: bigint, tokenAddress?: Address) => {
    if (!hasValidFactory) {
      console.error('Factory address not available. effectiveFactoryAddress=', effectiveFactoryAddress)
      return
    }
    const token = tokenAddress || effectiveTokenAddress
    if (!token || isZeroAddress(token)) {
      console.error('Token address not available. token=', token)
      return
    }
    console.log('Approving', amount.toString(), 'to factory', effectiveFactoryAddress, 'for token', token)
    approve({
      address: token,
      abi: erc20Abi,
      functionName: 'approve',
      args: [effectiveFactoryAddress, amount],
      gas: 100_000n,
    })
  }

  const handleCreateMarket = async (
    token: Address,
    statement: string,
    collateral: bigint,
    odds: bigint
  ) => {
    if (!hasValidFactory) {
      console.error('Factory address not available. effectiveFactoryAddress=', effectiveFactoryAddress)
      return
    }
    console.log('Creating market on factory', effectiveFactoryAddress, 'with token', token)
    // V2 uses createBinaryMarket with separate yesOdds and noOdds
    // For simplicity, use same odds for both (fair market)
    createMarket({
      address: effectiveFactoryAddress,
      abi: challengerFactoryV2Abi,
      functionName: 'createBinaryMarket',
      args: [token, statement, collateral, odds, odds], // yesOdds = noOdds
      gas: 500_000n,
    })
  }

  const needsApproval = (amount: bigint): boolean => {
    if (!allowance) return true
    return allowance < amount
  }

  return {
    // Contract addresses (for UI to display/use)
    factoryAddress: effectiveFactoryAddress,
    defaultTokenAddress: effectiveTokenAddress,
    hasValidFactory,
    hasValidToken,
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
    // Create market
    createMarket: handleCreateMarket,
    isCreating,
    isCreateConfirming,
    isCreateConfirmed,
    createError,
    // Combined loading state
    isLoading: isLoadingFactory || isLoadingToken || isApproving || isApproveConfirming || isCreating || isCreateConfirming,
  }
}
