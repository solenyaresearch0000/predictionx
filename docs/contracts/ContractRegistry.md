# ContractRegistry

> **Source**: `contracts/src/ContractRegistry.sol`
> **Pattern**: Non-upgradeable (owned via `Ownable2Step`)
> **Inherits**: `Ownable2Step`

## Overview

A simple on-chain name-to-address registry. The frontend reads contract addresses from here instead of hardcoding them. When contracts are redeployed, only the registry needs updating — no frontend changes required.

## How It Works

The registry maps human-readable names (strings) to contract addresses:

```
"ChallengerFactoryV2" → 0x10C46e...C45B
"MockUSDT"            → 0x...
```

The frontend's `useContractRegistry` hook reads from this registry on page load.

## Functions

### Write (Owner-Only)

```solidity
// Register a new contract
function register(string calldata name, address contractAddress) external onlyOwner

// Update existing contract address
function update(string calldata name, address newAddress) external onlyOwner

// Remove a contract from registry
function remove(string calldata name) external onlyOwner

// Register multiple contracts at once
function batchRegister(string[] calldata names, address[] calldata addresses) external onlyOwner
```

### Read (Public)

```solidity
// Get address by name (returns address(0) if not found)
function get(string calldata name) external view returns (address)

// Get address by name (reverts if not found)
function getStrict(string calldata name) external view returns (address)

// Check if name is registered
function isRegistered(string calldata name) external view returns (bool)

// Get all registered names
function getAllNames() external view returns (string[] memory)

// Get all contracts (names + addresses)
function getAll() external view returns (string[] memory names, address[] memory addresses)

// Count of registered contracts
function count() external view returns (uint256)
```

## Ownership

Uses `Ownable2Step` — ownership transfers require the new owner to explicitly accept, preventing accidental transfers.

## Events

```solidity
event ContractRegistered(string indexed name, address indexed contractAddress);
event ContractUpdated(string indexed name, address indexed oldAddress, address indexed newAddress);
event ContractRemoved(string indexed name, address indexed contractAddress);
```
