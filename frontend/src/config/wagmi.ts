import { http, createConfig, createStorage } from 'wagmi'
import { bscTestnet } from 'wagmi/chains'
import { injected, walletConnect } from 'wagmi/connectors'

// BNB Testnet Chain ID: 97
const projectId = 'fusionx-challenger-mode' // For WalletConnect

export const config = createConfig({
  chains: [bscTestnet],
  connectors: [
    injected(),
    walletConnect({
      projectId,
      metadata: {
        name: 'FusionX',
        description: 'Challenger Mode Prediction Markets',
        url: 'https://fusionx.finance',
        icons: ['https://fusionx.finance/logo.png']
      }
    }),
  ],
  storage: createStorage({ storage: window.localStorage }),
  transports: {
    [bscTestnet.id]: http('https://data-seed-prebsc-1-s1.binance.org:8545/'),
  },
})

declare module 'wagmi' {
  interface Register {
    config: typeof config
  }
}
