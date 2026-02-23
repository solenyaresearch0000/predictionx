import { type Address } from 'viem'

// Contract Registry address - read from environment
export const REGISTRY_ADDRESS = (import.meta.env.VITE_CONTRACT_REGISTRY || '0x0000000000000000000000000000000000000000') as Address

// Well-known contract names in the registry
export const ContractNames = {
  FACTORY: 'ChallengerFactory',
  FACTORY_V2: 'ChallengerFactoryV2',
  DEFAULT_TOKEN: 'MockUSDT', // Changed to match deployed contract name
  USDT: 'MockUSDT',
  USDC: 'USDC',
} as const
export type ContractName = (typeof ContractNames)[keyof typeof ContractNames]

// Legacy: Direct contract addresses (fallbacks if registry not available)
export const contracts = {
  // Registry address
  registry: REGISTRY_ADDRESS,

  // Factory address - fallback to env var
  factory: (import.meta.env.VITE_FACTORY_ADDRESS || '0x0000000000000000000000000000000000000000') as Address,

  // Default token for betting - fallback to env var
  defaultToken: (import.meta.env.VITE_USDT_ADDRESS || '0x0000000000000000000000000000000000000000') as Address,
} as const

// WAD constant (1e18) for fixed-point math
export const WAD = BigInt(10 ** 18)

// Format WAD to human readable
export function formatWad(value: bigint, decimals = 2): string {
  const divisor = BigInt(10 ** (18 - decimals))
  const scaled = Number(value / divisor) / (10 ** decimals)
  return scaled.toFixed(decimals)
}

// Parse human readable to WAD
export function parseWad(value: string): bigint {
  const [whole, decimal = ''] = value.split('.')
  const paddedDecimal = decimal.padEnd(18, '0').slice(0, 18)
  return BigInt(whole + paddedDecimal)
}

// Format odds (e.g., 1.5e18 -> "1.50x")
export function formatOdds(odds: bigint): string {
  return `${formatWad(odds)}x`
}

// Parse odds input (e.g., "1.5" -> 1.5e18)
export function parseOdds(value: string): bigint {
  const num = parseFloat(value)
  if (!Number.isFinite(num) || num <= 0) return 0n
  return BigInt(Math.floor(num * 1e18))
}

// Market state constants (matches Solidity IChallengerMarketV2.State enum)
export const MarketState = {
  Open: 0,
  Resolved: 1,         // LEGACY — pre-upgrade markets only, claims still work
  Cancelled: 2,
  PendingApproval: 3,  // Outcome declared, awaiting admin sign-off
  Approved: 4,         // Admin approved, claims open
  Disputed: 5,         // Deactivated — kept for enum compatibility, not exposed in UI
  Rejected: 6,         // Admin rejected, refunds available
} as const
export type MarketState = (typeof MarketState)[keyof typeof MarketState]

// Admin wallet — can resolve, approve, reject markets
export const ADMIN_ADDRESS = '0x2018b0c31c608c51dc198f2fcdd417ae1cbab252'

// Timelock disabled for this version (PAYOUT_TIMELOCK = 0 in factory)
// export const PAYOUT_TIMELOCK_MS = 0

// Dispute feature deactivated for this version — constant kept for future use
// export const DISPUTE_WINDOW_MS = 4 * 60 * 60 * 1000

// Market outcome constants (matches Solidity IChallengerMarketV2.Outcome enum)
export const MarketOutcome = {
  None: 0,
  CreatorWins: 1,
  ChallengersWin: 2
} as const
export type MarketOutcome = (typeof MarketOutcome)[keyof typeof MarketOutcome]

// Zero address check
export const isZeroAddress = (address: Address | undefined): boolean => {
  return !address || address === '0x0000000000000000000000000000000000000000'
}
