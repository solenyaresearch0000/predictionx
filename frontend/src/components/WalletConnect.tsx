import { useAccount, useDisconnect, useChainId, useSwitchChain } from 'wagmi'
import { useOpenConnectModal, useSignInEmail } from '@0xsequence/connect'
import { bscTestnet } from 'wagmi/chains'
import { isEmbeddedWalletEnabled, isSocialLoginEnabled } from '../config/sequence'

export function WalletConnect() {
  const { address, isConnected } = useAccount()
  const { disconnect } = useDisconnect()
  const { setOpenConnectModal } = useOpenConnectModal()
  const chainId = useChainId()
  const email = useSignInEmail() // Get email if logged in via social
  const { switchChain, isPending: isSwitching } = useSwitchChain()

  const isWrongNetwork = isConnected && chainId !== bscTestnet.id

  const handleSwitchNetwork = () => {
    switchChain({ chainId: bscTestnet.id })
  }

  if (isConnected) {
    return (
      <div className="flex items-center gap-2">
        {isWrongNetwork && (
          <button
            onClick={handleSwitchNetwork}
            disabled={isSwitching}
            className="px-2 py-1 bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/40 rounded text-xs transition-colors disabled:opacity-50 hidden sm:block"
          >
            {isSwitching ? 'Switching...' : 'Switch to BNB Testnet'}
          </button>
        )}
        <div className="flex items-center gap-1">
          <span className="flex items-center gap-1.5 px-2 py-1.5 bg-[var(--fusionx-bg-input)] rounded-l-lg text-xs font-mono text-[var(--fusionx-text)]">
            {email && (
              <span className="w-2 h-2 bg-green-500 rounded-full" title="Social Login" />
            )}
            {address?.slice(0, 6)}...{address?.slice(-4)}
          </span>
          <button
            onClick={() => disconnect()}
            title="Disconnect Wallet"
            className="flex items-center px-2 py-1.5 bg-red-500/20 hover:bg-red-500/40 text-red-400 rounded-r-lg transition-colors text-xs font-medium"
          >
            ✕
          </button>
        </div>
      </div>
    )
  }

  return (
    <button
      onClick={() => setOpenConnectModal(true)}
      className="px-3 py-2 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors text-xs sm:text-sm whitespace-nowrap"
    >
      {isSocialLoginEnabled ? 'Sign In' : 'Connect'}
    </button>
  )
}

/**
 * Simpler version that just shows a connect button
 * Use this for inline CTAs
 */
export function ConnectButton({ className = '' }: { className?: string }) {
  const { isConnected } = useAccount()
  const { setOpenConnectModal } = useOpenConnectModal()

  if (isConnected) return null

  return (
    <button
      onClick={() => setOpenConnectModal(true)}
      className={`px-4 py-2 bg-[var(--fusionx-primary)] hover:bg-[var(--fusionx-primary-hover)] text-black font-semibold rounded-lg transition-colors ${className}`}
    >
      {isSocialLoginEnabled ? 'Sign In to Continue' : 'Connect Wallet'}
    </button>
  )
}

/**
 * Component that shows wallet connection status
 * Use this for debugging and development
 */
export function WalletStatus() {
  const { address, isConnected, connector } = useAccount()
  const email = useSignInEmail()
  const chainId = useChainId()

  if (!isConnected) {
    return (
      <div className="p-4 bg-[var(--fusionx-bg-card)] rounded-lg">
        <p className="text-[var(--fusionx-text-muted)]">Not connected</p>
        <p className="text-xs text-[var(--fusionx-text-muted)] mt-1">
          Social login: {isEmbeddedWalletEnabled ? 'Enabled' : 'Disabled'}
        </p>
      </div>
    )
  }

  return (
    <div className="p-4 bg-[var(--fusionx-bg-card)] rounded-lg space-y-2">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 bg-green-500 rounded-full" />
        <span className="text-sm font-medium">Connected</span>
      </div>
      <div className="text-xs space-y-1 text-[var(--fusionx-text-muted)]">
        <p>Address: {address}</p>
        <p>Connector: {connector?.name || 'Unknown'}</p>
        <p>Chain ID: {chainId}</p>
        {email && <p>Email: {email}</p>}
        <p>Wallet Type: {email ? 'Smart Wallet (Social)' : 'External Wallet'}</p>
      </div>
    </div>
  )
}
