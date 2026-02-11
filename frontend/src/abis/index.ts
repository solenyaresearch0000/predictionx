import ChallengerMarketABI from './ChallengerMarket.json'
import ChallengerMarketV2ABI from './ChallengerMarketV2.json'
import ChallengerFactoryABI from './ChallengerFactory.json'
import ChallengerFactoryV2ABI from './ChallengerFactoryV2.json'
import ContractRegistryABI from './ContractRegistry.json'

// Type for ABI entries
type AbiEntry = {
  type: string
  name?: string
  inputs?: readonly { name: string; type: string; internalType?: string }[]
  outputs?: readonly { name: string; type: string; internalType?: string }[]
  stateMutability?: string
}

// Use type assertion for JSON imports
export const challengerMarketAbi = ChallengerMarketABI as unknown as readonly AbiEntry[]

export const challengerMarketV2Abi = ChallengerMarketV2ABI as unknown as readonly AbiEntry[]

export const challengerFactoryAbi = ChallengerFactoryABI as unknown as readonly AbiEntry[]

export const challengerFactoryV2Abi = ChallengerFactoryV2ABI as unknown as readonly AbiEntry[]

export const contractRegistryAbi = ContractRegistryABI as unknown as readonly AbiEntry[]

// ERC20 ABI for token approvals and balance checks
export const erc20Abi = [
  {
    type: 'function',
    name: 'approve',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' }
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable'
  },
  {
    type: 'function',
    name: 'allowance',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' }
    ],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'balanceOf',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'decimals',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'symbol',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'name',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'transfer',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' }
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable'
  },
  {
    type: 'function',
    name: 'mint',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' }
    ],
    outputs: [],
    stateMutability: 'nonpayable'
  }
] as const
