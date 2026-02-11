import { useAllContracts, useFactoryAddress, useDefaultTokenAddress } from '../hooks'
import { REGISTRY_ADDRESS, isZeroAddress } from '../config/contracts'

/**
 * Component to display contract registry status
 * Useful for verifying deployment configuration
 */
export function ContractStatus() {
  const { address: factoryAddress, isV2, isLoading: factoryLoading } = useFactoryAddress()
  const { address: tokenAddress, isLoading: tokenLoading } = useDefaultTokenAddress()
  const { contracts, isRegistryAvailable, isLoading: allLoading } = useAllContracts()

  const isLoading = factoryLoading || tokenLoading || allLoading

  if (isLoading) {
    return (
      <div className="p-4 bg-gray-800 rounded-lg">
        <p className="text-gray-400">Loading contract configuration...</p>
      </div>
    )
  }

  const registryConfigured = !isZeroAddress(REGISTRY_ADDRESS)
  const factoryConfigured = !isZeroAddress(factoryAddress)
  const tokenConfigured = !isZeroAddress(tokenAddress)

  return (
    <div className="p-4 bg-gray-800 rounded-lg space-y-3">
      <h3 className="text-lg font-semibold text-white">Contract Configuration</h3>

      {/* Registry Status */}
      <div className="flex items-center gap-2">
        <StatusIndicator ok={registryConfigured && isRegistryAvailable} />
        <span className="text-gray-300">Registry:</span>
        <code className="text-xs text-gray-400 truncate max-w-48">
          {registryConfigured ? REGISTRY_ADDRESS : 'Not configured'}
        </code>
      </div>

      {/* Factory Status */}
      <div className="flex items-center gap-2">
        <StatusIndicator ok={factoryConfigured} />
        <span className="text-gray-300">Factory{isV2 ? ' V2' : ''}:</span>
        <code className="text-xs text-gray-400 truncate max-w-48">
          {factoryConfigured ? factoryAddress : 'Not configured'}
        </code>
      </div>

      {/* Default Token Status */}
      <div className="flex items-center gap-2">
        <StatusIndicator ok={tokenConfigured} />
        <span className="text-gray-300">Default Token:</span>
        <code className="text-xs text-gray-400 truncate max-w-48">
          {tokenConfigured ? tokenAddress : 'Not configured'}
        </code>
      </div>

      {/* All Registered Contracts */}
      {isRegistryAvailable && contracts.size > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">
            Registered Contracts ({contracts.size})
          </h4>
          <div className="space-y-1 text-xs">
            {Array.from(contracts.entries()).map(([name, address]) => (
              <div key={name} className="flex items-center gap-2">
                <StatusIndicator ok={!isZeroAddress(address)} small />
                <span className="text-gray-400">{name}:</span>
                <code className="text-gray-500 truncate max-w-40">{address}</code>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warning if not configured */}
      {!factoryConfigured && (
        <div className="mt-3 p-2 bg-yellow-900/30 border border-yellow-700 rounded text-yellow-400 text-sm">
          Factory not configured. Deploy contracts and update REGISTRY_ADDRESS in config/contracts.ts
        </div>
      )}
    </div>
  )
}

function StatusIndicator({ ok, small = false }: { ok: boolean; small?: boolean }) {
  const size = small ? 'w-2 h-2' : 'w-3 h-3'
  const color = ok ? 'bg-green-500' : 'bg-red-500'
  return <div className={`${size} ${color} rounded-full`} />
}

export default ContractStatus
