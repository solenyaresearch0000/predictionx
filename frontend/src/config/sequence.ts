import { createConfig } from '@0xsequence/connect'
import { bscTestnet } from 'wagmi/chains'
import { fallback, http } from 'wagmi'

/**
 * Sequence Connect Configuration for FusionX
 *
 * Features:
 * - Social login (Email, Google if configured)
 * - Smart wallet (ERC-4337)
 * - Gas sponsorship on BNB testnet
 */

const projectAccessKey = import.meta.env.VITE_SEQUENCE_PROJECT_KEY || ''
const waasConfigKey = import.meta.env.VITE_SEQUENCE_WAAS_KEY || ''

// Warn in dev if keys are missing
if (import.meta.env.DEV) {
  if (!projectAccessKey) {
    console.warn('[Sequence] Missing VITE_SEQUENCE_PROJECT_KEY')
  }
  if (!waasConfigKey) {
    console.warn('[Sequence] Missing VITE_SEQUENCE_WAAS_KEY - social login disabled')
  }
}

// Create Sequence config using 'universal' wallet type so that both:
// - Sequence embedded wallet (social login / WaaS) when waasConfigKey is set
// - External wallets (MetaMask, Rabby, and other injected wallets) are available
export const sequenceConfig = createConfig('universal', {
  appName: 'FusionX',
  projectAccessKey,
  waasConfigKey,
  chainIds: [bscTestnet.id],
  defaultChainId: bscTestnet.id,
  defaultTheme: 'dark',
  position: 'center',
  signIn: {
    projectName: 'FusionX',
    useMock: import.meta.env.DEV && !waasConfigKey,
  },
  email: true,
  wagmiConfig: {
    transports: {
      [bscTestnet.id]: fallback([
        http('https://data-seed-prebsc-1-s1.binance.org:8545/'),
        http('https://bsc-testnet-rpc.publicnode.com'),
        http(`https://nodes.sequence.app/bsc-testnet/${projectAccessKey}`),
      ]),
    },
  },
})

// Export for use in components
export const supportedChain = bscTestnet
export const isEmbeddedWalletEnabled = Boolean(waasConfigKey)
export const isSocialLoginEnabled = Boolean(waasConfigKey)
