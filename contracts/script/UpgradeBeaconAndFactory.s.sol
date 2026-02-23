// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";

/// @title Upgrade both beacon (market impl) and factory implementation
/// @dev Adds withdrawPlatformFeesTo() on market + withdrawMarketPlatformFees() on factory
contract UpgradeBeaconAndFactory is Script {
    address constant FACTORY_PROXY = 0x10C46e779712a9A3e974CeDf0885F28800E2C45B;

    function run() external {
        console.log("=== Beacon + Factory Upgrade ===");
        console.log("Factory proxy:", FACTORY_PROXY);

        vm.txGasPrice(3 gwei);
        vm.startBroadcast();

        // 1. Deploy new market implementation (beacon target)
        ChallengerMarketV2 newMarketImpl = new ChallengerMarketV2();
        console.log("New market impl:", address(newMarketImpl));

        // 2. Upgrade beacon to new market implementation
        ChallengerFactoryV2(FACTORY_PROXY).upgradeMarketImplementation(address(newMarketImpl));
        console.log("Beacon upgraded to new market impl");

        // 3. Deploy new factory implementation
        ChallengerFactoryV2 newFactoryImpl = new ChallengerFactoryV2();
        console.log("New factory impl:", address(newFactoryImpl));

        // 4. Upgrade factory UUPS proxy
        ChallengerFactoryV2(FACTORY_PROXY).upgradeToAndCall(address(newFactoryImpl), "");
        console.log("Factory proxy upgraded");

        // Verify
        console.log("Market impl:", ChallengerFactoryV2(FACTORY_PROXY).getMarketImplementation());
        console.log("Fee recipient:", ChallengerFactoryV2(FACTORY_PROXY).feeRecipient());

        vm.stopBroadcast();
    }
}
