import { useState } from 'react'
import { useAccount, useWriteContract, useWaitForTransactionReceipt, useReadContract } from 'wagmi'
import { parseUnits, formatUnits } from 'viem'
import { erc20Abi } from '../abis'
import { useDefaultTokenAddress } from '../hooks/useContractRegistry'
import { isZeroAddress, contracts } from '../config/contracts'

const MINT_AMOUNT = parseUnits('10000', 18) // 10,000 mUSDT
const BSC_TESTNET_CHAIN_ID = 97

// Minimal ABI for Sequence callContract (needs JSON string)
const MINT_ABI = JSON.stringify([
  {
    type: 'function',
    name: 'mint',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
])

export function Faucet() {
  const { address: userAddress, isConnected, connector } = useAccount()
  const { address: tokenAddress, isLoading: isLoadingToken } = useDefaultTokenAddress()

  const isWaas = connector?.id === 'sequence-waas'

  // Use fallback directly if registry lookup fails
  const effectiveTokenAddress = !isZeroAddress(tokenAddress) ? tokenAddress : contracts.defaultToken
  const hasValidToken = !isZeroAddress(effectiveTokenAddress)

  // Get user balance
  const { data: balance, refetch: refetchBalance } = useReadContract({
    address: effectiveTokenAddress,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: userAddress ? [userAddress] : undefined,
    query: {
      enabled: !!userAddress && hasValidToken,
    },
  })

  // --- wagmi path (external wallets) ---
  const {
    writeContract: mint,
    data: mintHash,
    isPending: isMintingWagmi,
    error: mintErrorWagmi,
  } = useWriteContract()

  const { isLoading: isConfirmingWagmi, isSuccess: isConfirmedWagmi } =
    useWaitForTransactionReceipt({
      hash: mintHash,
      query: {
        enabled: !!mintHash,
      },
    })

  // --- WaaS direct path (bypasses feeOptions intent) ---
  // Access SequenceWaaS client directly from the wagmi connector
  const sequenceWaaS = isWaas ? (connector as any)?.sequenceWaas : null
  const [waasMinting, setWaasMinting] = useState(false)
  const [waasSuccess, setWaasSuccess] = useState(false)
  const [waasError, setWaasError] = useState<string | null>(null)

  const handleMintWaaS = async () => {
    if (!userAddress || !hasValidToken || !effectiveTokenAddress) return
    setWaasMinting(true)
    setWaasError(null)
    setWaasSuccess(false)
    try {
      console.log('[WaaS Direct] Calling mint on', effectiveTokenAddress, 'for', userAddress)
      const resp = await sequenceWaaS.callContract({
        network: BSC_TESTNET_CHAIN_ID,
        to: effectiveTokenAddress,
        abi: MINT_ABI,
        func: 'mint',
        args: [userAddress, MINT_AMOUNT.toString()],
      } as any)
      console.log('[WaaS Direct] Response:', resp)
      if (resp.code === 'transactionReceipt') {
        setWaasSuccess(true)
        refetchBalance()
      } else {
        setWaasError((resp as any).data?.error || 'Transaction failed')
      }
    } catch (err: any) {
      console.error('[WaaS Direct] Error:', err)
      setWaasError(err?.message || 'Unknown error')
    } finally {
      setWaasMinting(false)
    }
  }

  const handleMintWagmi = () => {
    if (!userAddress || !hasValidToken || !effectiveTokenAddress) {
      console.error('Cannot mint: userAddress=', userAddress, 'tokenAddress=', effectiveTokenAddress)
      return
    }
    console.log('Minting to', userAddress, 'from token', effectiveTokenAddress)
    mint({
      address: effectiveTokenAddress,
      abi: erc20Abi,
      functionName: 'mint',
      args: [userAddress, MINT_AMOUNT],
      gas: 200_000n,
    })
  }

  // Refetch balance after wagmi mint
  if (isConfirmedWagmi) {
    refetchBalance()
  }

  if (!isConnected) {
    return null
  }

  // Unified state
  const isMinting = isWaas ? waasMinting : isMintingWagmi
  const isConfirming = isWaas ? false : isConfirmingWagmi
  const isConfirmed = isWaas ? waasSuccess : isConfirmedWagmi
  const error = isWaas ? (waasError ? new Error(waasError) : null) : mintErrorWagmi
  const handleMint = isWaas ? handleMintWaaS : handleMintWagmi

  const formattedBalance = balance ? formatUnits(balance as bigint, 18) : '0'
  const isDisabled = isMinting || isConfirming || !hasValidToken || isLoadingToken

  return (
    <div className="p-4 bg-[var(--fusionx-bg-card)] border border-[var(--fusionx-border)] rounded-xl">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-[var(--fusionx-text)]">Testnet Faucet</h3>
        <span className="text-xs text-[var(--fusionx-text-secondary)]">BNB Testnet</span>
      </div>

      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-[var(--fusionx-text-secondary)]">Your Balance:</span>
        <span className="font-mono text-[var(--fusionx-text)]">
          {Number(formattedBalance).toLocaleString()} mUSDT
        </span>
      </div>

      {!hasValidToken && (
        <p className="text-xs text-red-400 mb-2">
          Token address not configured. Add VITE_USDT_ADDRESS to .env
        </p>
      )}

      <button
        onClick={handleMint}
        disabled={isDisabled}
        className="w-full py-2 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors disabled:opacity-50 text-sm"
      >
        {isLoadingToken ? 'Loading...' : isMinting ? 'Minting...' : isConfirming ? 'Confirming...' : 'Claim 10,000 mUSDT'}
      </button>

      {isConfirmed && (
        <p className="text-xs text-green-500 mt-2 text-center">
          Successfully minted 10,000 mUSDT!
        </p>
      )}

      {error && (
        <p className="text-xs text-red-400 mt-2 text-center">
          {(() => {
            const msg = error.message + (error.cause ? ` ${error.cause}` : '')
            if (msg.includes('gas tank') || msg.includes('NotEnoughBalance'))
              return 'Gas sponsorship depleted. Top up at sequence.build'
            if (msg.includes('internal error'))
              return 'Transaction relay failed. Gas sponsor may be depleted.'
            return `Error: ${error.message.slice(0, 120)}`
          })()}
        </p>
      )}
    </div>
  )
}
