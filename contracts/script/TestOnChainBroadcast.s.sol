// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {IChallengerMarketV2} from "../src/interfaces/IChallengerMarketV2.sol";

interface IMockUSDT {
    function mint(address to, uint256 amount) external;
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address) external view returns (uint256);
}

/// @title On-chain broadcast test — happy paths only (no reverts)
/// @dev Executes real transactions on testnet to verify end-to-end flows
contract TestOnChainBroadcast is Script {
    ChallengerFactoryV2 constant factory = ChallengerFactoryV2(0x10C46e779712a9A3e974CeDf0885F28800E2C45B);
    IMockUSDT constant usdt = IMockUSDT(0x15d495522538053990BeBF72144F83C732Db4042);
    address constant MUSDT = 0x15d495522538053990BeBF72144F83C732Db4042;
    uint256 constant WAD = 1e18;

    function run() external {
        console.log("=== On-Chain Broadcast Test (Happy Paths) ===");

        vm.txGasPrice(3 gwei);
        vm.startBroadcast();

        // Mint + approve
        usdt.mint(msg.sender, 500 * WAD);
        usdt.approve(address(factory), type(uint256).max);

        // === Flow 1: Create → Resolve CreatorWins → Approve → Claim ===
        address m1 = factory.createMarket(MUSDT, "Broadcast test: CreatorWins claim", 100 * WAD, 2 * WAD, 0, 0);
        console.log("Market 1 (CreatorWins flow):", m1);

        factory.resolveMarket(m1, IChallengerMarketV2.Outcome.CreatorWins);
        factory.approvePayout(m1);

        uint256 bal1 = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(m1).claim();
        uint256 claimed = usdt.balanceOf(msg.sender) - bal1;
        console.log("Creator claimed:", claimed);
        require(claimed == 100 * WAD, "Claim amount mismatch");

        // === Flow 2: Create → Resolve → Reject → Refund ===
        address m2 = factory.createMarket(MUSDT, "Broadcast test: Reject refund", 50 * WAD, 1.5e18, 0, 0);
        console.log("Market 2 (Reject flow):", m2);

        factory.resolveMarket(m2, IChallengerMarketV2.Outcome.ChallengersWin);
        factory.rejectPayout(m2, "Testing rejection flow");

        uint256 bal2 = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(m2).refund();
        uint256 refunded = usdt.balanceOf(msg.sender) - bal2;
        console.log("Creator refunded:", refunded);
        require(refunded == 50 * WAD, "Refund amount mismatch");

        // === Flow 3: Create → Cancel → Refund ===
        address m3 = factory.createMarket(MUSDT, "Broadcast test: Cancel refund", 25 * WAD, 3 * WAD, 0, 0);
        console.log("Market 3 (Cancel flow):", m3);

        factory.cancelMarket(m3);

        uint256 bal3 = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(m3).refund();
        uint256 cancelRefunded = usdt.balanceOf(msg.sender) - bal3;
        console.log("Creator cancel-refunded:", cancelRefunded);
        require(cancelRefunded == 25 * WAD, "Cancel refund amount mismatch");

        // === Flow 4: Create with timestamps ===
        uint256 futureStart = block.timestamp + 1 hours;
        uint256 futureEnd = block.timestamp + 48 hours;
        address m4 = factory.createMarket(MUSDT, "Broadcast test: Timed market", 10 * WAD, 2 * WAD, futureStart, futureEnd);
        console.log("Market 4 (Timed):", m4);
        console.log("  startTime:", ChallengerMarketV2(m4).startTime());
        console.log("  endTime:", ChallengerMarketV2(m4).endTime());

        // Cancel timed market to recover collateral
        factory.cancelMarket(m4);
        ChallengerMarketV2(m4).refund();

        // === Flow 5: Custom fee market ===
        address m5 = factory.createMarketWithCustomFee(MUSDT, "Broadcast test: Custom fee", 20 * WAD, 2 * WAD, 0.03e18, 0, 0);
        console.log("Market 5 (Custom fee):", m5);
        console.log("  creatorFeeRate:", ChallengerMarketV2(m5).creatorFeeRate());

        // Cancel to recover
        factory.cancelMarket(m5);
        ChallengerMarketV2(m5).refund();

        vm.stopBroadcast();

        // Verify final state
        console.log("\n=== Verification ===");
        console.log("Markets count:", factory.getMarketsCount());
        console.log("MIN_COLLATERAL:", factory.MIN_COLLATERAL());
        console.log("Market impl:", factory.getMarketImplementation());
        console.log("\nALL BROADCAST TESTS PASSED");
    }
}
