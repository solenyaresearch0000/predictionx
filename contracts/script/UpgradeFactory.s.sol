// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";

/// @title Upgrade ChallengerFactoryV2 implementation
/// @dev Run with: forge script script/UpgradeFactory.s.sol:UpgradeFactory --rpc-url bsc_testnet --broadcast -vvvv
contract UpgradeFactory is Script {
    // Current factory proxy address
    address constant FACTORY_PROXY = 0x10C46e779712a9A3e974CeDf0885F28800E2C45B;

    function run() external {
        console.log("=== Factory Upgrade ===");
        console.log("Proxy:", FACTORY_PROXY);

        vm.txGasPrice(5 gwei);
        vm.startBroadcast();

        // 1. Deploy new implementation
        ChallengerFactoryV2 newImpl = new ChallengerFactoryV2();
        console.log("New implementation:", address(newImpl));
        console.log("PAYOUT_TIMELOCK:", newImpl.PAYOUT_TIMELOCK());

        // 2. Upgrade proxy to new implementation
        ChallengerFactoryV2(FACTORY_PROXY).upgradeToAndCall(address(newImpl), "");
        console.log("Factory proxy upgraded!");

        // Verify
        console.log("Verified PAYOUT_TIMELOCK:", ChallengerFactoryV2(FACTORY_PROXY).PAYOUT_TIMELOCK());

        vm.stopBroadcast();
    }
}
