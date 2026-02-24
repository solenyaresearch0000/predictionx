# Deployed Addresses

## BSC Testnet (Chain ID: 97)

### Core Contracts

| Contract | Address | Type |
|----------|---------|------|
| ChallengerFactoryV2 (Proxy) | `0x10C46e779712a9A3e974CeDf0885F28800E2C45B` | UUPS Proxy |
| ChallengerMarketV2 (Implementation) | `0xA3Faf0d2606f553a8d68FF6Ec80C48B17FC42D98` | Beacon Implementation |
| UpgradeableBeacon | `0x4c69874d99a9bf03cbc9772a77a6b7de54f57a42` | Beacon |
| ContractRegistry | *(check environment)* | Non-upgradeable |
| MockUSDT | *(check registry)* | ERC-20 Test Token |

### Key Addresses

| Role | Address |
|------|---------|
| Factory Owner / Deployer | `0xD6B9aDa185bB24A65A4d8A3AacE1b5724c458a12` |
| Admin / Resolver | `0x2018b0c31c608c51dc198f2fcdd417ae1cbab252` |
| Fee Recipient (current) | `0x2018b0c31c608c51dc198f2fcdd417ae1cbab252` |

### Implementation History

| Version | Address | Date | Changes |
|---------|---------|------|---------|
| V2.0 | `0x7595B804c586c3129Df05b9cb90C1F5d7340aE96` | Initial | Base V2 implementation |
| V2.1 | `0x32a3AF42087f1b8725a3CA3B34C629AB9D1e851d` | 2026-02-23 | Added factory owner fee withdrawal |
| V2.2 | `0xA3Faf0d2606f553a8d68FF6Ec80C48B17FC42D98` | 2026-02-23 | Added resolver fee withdrawal |

### Market Count

21 markets deployed as of 2026-02-23.

## Verifying Contracts

### Check Current Implementation
```bash
cast call 0x10C46e779712a9A3e974CeDf0885F28800E2C45B \
  "getMarketImplementation()(address)" \
  --rpc-url https://bsc-testnet-rpc.publicnode.com
```

### Check Factory Owner
```bash
cast call 0x10C46e779712a9A3e974CeDf0885F28800E2C45B \
  "owner()(address)" \
  --rpc-url https://bsc-testnet-rpc.publicnode.com
```

### Check Fee Recipient
```bash
cast call 0x10C46e779712a9A3e974CeDf0885F28800E2C45B \
  "feeRecipient()(address)" \
  --rpc-url https://bsc-testnet-rpc.publicnode.com
```

### List All Markets
```bash
cast call 0x10C46e779712a9A3e974CeDf0885F28800E2C45B \
  "getMarkets()(address[])" \
  --rpc-url https://bsc-testnet-rpc.publicnode.com
```
