// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ContractRegistry} from "../src/ContractRegistry.sol";

/// @title DeploySafe — Mainnet deployment script for FusionX (multi-sig ownership)
/// @notice Deploys all contracts, then transfers ownership to a Safe multi-sig.
///         For testnet iteration, use DeployBscTestnet.s.sol instead.
///
/// @dev MAINNET WORKFLOW (3-of-4 multi-sig):
///
///   Step 1 — Dry-run to generate raw transactions:
///     SAFE_ADDRESS=0x... forge script script/DeploySafe.s.sol:DeploySafe \
///       --rpc-url bsc_mainnet --slow --dry-run -vvvv
///
///   Step 2 — Extract calldata for Safe proposal:
///     ./script/propose-to-safe.sh 56
///
///   Step 3 — Import safe-batch.json into Safe Transaction Builder,
///            have 3/4 signers review bytecode and sign.
///
///   Step 4 — Execute, then verify:
///     ./script/verify.sh <factory_proxy> <market_impl> <registry> bsc_mainnet
///
///   ALTERNATIVE — Hardware wallet direct broadcast (single signer, for initial deploy):
///     SAFE_ADDRESS=0x... forge script script/DeploySafe.s.sol:DeploySafe \
///       --rpc-url bsc_mainnet --broadcast --ledger --sender <hw_wallet_addr> -vvvv
contract DeploySafe is Script {
    address public SAFE_ADDRESS;
    address public FEE_RECIPIENT;

    function run() external {
        SAFE_ADDRESS = vm.envAddress("SAFE_ADDRESS");
        FEE_RECIPIENT = vm.envOr("FEE_RECIPIENT", SAFE_ADDRESS);

        require(SAFE_ADDRESS != address(0), "SAFE_ADDRESS env var required");

        console.log("=== FusionX Mainnet Deployment ===");
        console.log("Safe (owner):", SAFE_ADDRESS);
        console.log("Fee recipient:", FEE_RECIPIENT);

        vm.startBroadcast();

        // 1. Deploy ContractRegistry
        ContractRegistry registry = new ContractRegistry();
        console.log("ContractRegistry:", address(registry));

        // 2. Deploy ChallengerMarketV2 implementation (stateless, for Beacon)
        ChallengerMarketV2 marketImpl = new ChallengerMarketV2();
        console.log("ChallengerMarketV2 impl:", address(marketImpl));

        // 3. Deploy ChallengerFactoryV2 implementation
        ChallengerFactoryV2 factoryImpl = new ChallengerFactoryV2();
        console.log("ChallengerFactoryV2 impl:", address(factoryImpl));

        // 4. Deploy UUPS Proxy, initialized with fee recipient
        bytes memory initData = abi.encodeWithSelector(
            ChallengerFactoryV2.initialize.selector,
            FEE_RECIPIENT,
            address(marketImpl)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(factoryImpl), initData);
        console.log("ChallengerFactoryV2 proxy:", address(proxy));

        // 5. Transfer ALL ownership to Safe
        registry.transferOwnership(SAFE_ADDRESS);
        console.log("Registry ownership -> Safe");

        ChallengerFactoryV2 factoryProxy = ChallengerFactoryV2(address(proxy));
        if (factoryProxy.owner() != SAFE_ADDRESS) {
            factoryProxy.transferOwnership(SAFE_ADDRESS);
            console.log("Factory ownership -> Safe");
        }

        vm.stopBroadcast();

        console.log("\n=== Deployment Summary ===");
        console.log("Chain ID:", block.chainid);
        console.log("ContractRegistry:", address(registry));
        console.log("ChallengerMarketV2 (impl):", address(marketImpl));
        console.log("ChallengerFactoryV2 (impl):", address(factoryImpl));
        console.log("ChallengerFactoryV2 (proxy):", address(proxy));
        console.log("Owner (Safe):", SAFE_ADDRESS);
        console.log("\nNext: ./script/verify.sh <proxy> <impl> <registry> bsc_mainnet");
    }
}
