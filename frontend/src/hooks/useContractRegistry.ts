import { useReadContract, useReadContracts } from 'wagmi'
import { type Address } from 'viem'
import { contractRegistryAbi } from '../abis'
import {
  REGISTRY_ADDRESS,
  ContractNames,
  type ContractName,
  contracts,
  isZeroAddress
} from '../config/contracts'

/**
 * Hook to get a single contract address from the registry
 * Falls back to legacy contracts if registry is not available
 */
export function useContractAddress(name: ContractName | string) {
  const registryAvailable = !isZeroAddress(REGISTRY_ADDRESS)

  const { data: address, isLoading, error, refetch } = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: contractRegistryAbi,
    functionName: 'get',
    args: [name],
    query: {
      enabled: registryAvailable,
      staleTime: 1000 * 60 * 5, // Cache for 5 minutes
    }
  })

  // Fallback to legacy contracts if registry not available
  const fallbackAddress = getFallbackAddress(name)
  const resolvedAddress = registryAvailable ? (address as Address | undefined) : fallbackAddress

  return {
    address: resolvedAddress,
    isLoading: registryAvailable ? isLoading : false,
    error,
    refetch,
    isFromRegistry: registryAvailable && !isZeroAddress(resolvedAddress),
  }
}

/**
 * Hook to get the factory address (V1 or V2)
 * Prefers V2 if available, falls back to V1
 */
export function useFactoryAddress() {
  const registryAvailable = !isZeroAddress(REGISTRY_ADDRESS)

  // Try to get both V1 and V2 factory addresses
  const { data: results, isLoading, error, refetch } = useReadContracts({
    contracts: [
      {
        address: REGISTRY_ADDRESS,
        abi: contractRegistryAbi,
        functionName: 'get',
        args: [ContractNames.FACTORY_V2],
      },
      {
        address: REGISTRY_ADDRESS,
        abi: contractRegistryAbi,
        functionName: 'get',
        args: [ContractNames.FACTORY],
      },
    ],
    query: {
      enabled: registryAvailable,
      staleTime: 1000 * 60 * 5,
    }
  })

  let factoryAddress: Address | undefined
  let isV2 = false

  if (results) {
    const v2Address = results[0]?.result as Address | undefined
    const v1Address = results[1]?.result as Address | undefined

    // Prefer V2 if available
    if (v2Address && !isZeroAddress(v2Address)) {
      factoryAddress = v2Address
      isV2 = true
    } else if (v1Address && !isZeroAddress(v1Address)) {
      factoryAddress = v1Address
      isV2 = false
    }
  }

  // Fallback to legacy config
  if (!registryAvailable || !factoryAddress) {
    factoryAddress = contracts.factory
  }

  return {
    address: factoryAddress,
    isV2,
    isLoading: registryAvailable ? isLoading : false,
    error,
    refetch,
  }
}

/**
 * Hook to get the default token address
 */
export function useDefaultTokenAddress() {
  const { address, isLoading, error, refetch, isFromRegistry } = useContractAddress(ContractNames.DEFAULT_TOKEN)

  // Fallback to legacy config
  const resolvedAddress = isFromRegistry ? address : contracts.defaultToken

  return {
    address: resolvedAddress,
    isLoading,
    error,
    refetch,
  }
}

/**
 * Hook to get all registered contracts
 */
export function useAllContracts() {
  const registryAvailable = !isZeroAddress(REGISTRY_ADDRESS)

  const { data, isLoading, error, refetch } = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: contractRegistryAbi,
    functionName: 'getAll',
    query: {
      enabled: registryAvailable,
      staleTime: 1000 * 60 * 5,
    }
  })

  const contractMap = new Map<string, Address>()

  if (data) {
    const [names, addresses] = data as [string[], Address[]]
    names.forEach((name, i) => {
      contractMap.set(name, addresses[i])
    })
  }

  return {
    contracts: contractMap,
    isLoading,
    error,
    refetch,
    isRegistryAvailable: registryAvailable,
  }
}

/**
 * Hook to check if a contract is registered
 */
export function useIsContractRegistered(name: string) {
  const registryAvailable = !isZeroAddress(REGISTRY_ADDRESS)

  const { data: isRegistered, isLoading, error } = useReadContract({
    address: REGISTRY_ADDRESS,
    abi: contractRegistryAbi,
    functionName: 'isRegistered',
    args: [name],
    query: {
      enabled: registryAvailable,
    }
  })

  return {
    isRegistered: isRegistered as boolean | undefined,
    isLoading,
    error,
  }
}

/**
 * Get fallback address from legacy contracts config
 */
function getFallbackAddress(name: string): Address | undefined {
  switch (name) {
    case ContractNames.FACTORY:
    case ContractNames.FACTORY_V2:
      return contracts.factory
    case ContractNames.DEFAULT_TOKEN:
    case ContractNames.USDT:
    case ContractNames.USDC:
      return contracts.defaultToken
    default:
      return undefined
  }
}

// Re-export for convenience
export { ContractNames, type ContractName }
