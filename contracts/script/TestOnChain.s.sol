// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {IChallengerMarketV2} from "../src/interfaces/IChallengerMarketV2.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

interface IMockUSDT {
    function mint(address to, uint256 amount) external;
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @title On-chain function test for audit-hardened contracts
/// @dev Tests all major contract functions on BSC testnet
contract TestOnChain is Script {
    ChallengerFactoryV2 constant factory = ChallengerFactoryV2(0x10C46e779712a9A3e974CeDf0885F28800E2C45B);
    IMockUSDT constant usdt = IMockUSDT(0x15d495522538053990BeBF72144F83C732Db4042);
    address constant MUSDT = 0x15d495522538053990BeBF72144F83C732Db4042;

    uint256 constant WAD = 1e18;
    uint256 passed;
    uint256 failed;

    function run() external {
        console.log("=== FusionX On-Chain Function Test Suite ===");
        console.log("Deployer:", msg.sender);
        console.log("Factory:", address(factory));
        console.log("MockUSDT:", MUSDT);

        vm.txGasPrice(3 gwei);
        vm.startBroadcast();

        // Mint fresh USDT for tests
        usdt.mint(msg.sender, 100_000 * WAD);
        usdt.approve(address(factory), type(uint256).max);

        // ============ TEST GROUP 1: Market Creation ============
        console.log("\n--- Test Group 1: Market Creation ---");

        // T1: Create valid market
        address market1 = factory.createMarket(
            MUSDT,
            "Test market - audit hardened v3",
            100 * WAD,  // 100 USDT collateral
            2 * WAD,    // 2x odds
            0,          // startTime = now
            0           // endTime = none
        );
        _check(market1 != address(0), "T1: createMarket succeeds");
        _check(
            ChallengerMarketV2(market1).state() == IChallengerMarketV2.State.Open,
            "T1: market is Open"
        );
        _check(
            ChallengerMarketV2(market1).collateral() == 100 * WAD,
            "T1: collateral stored correctly"
        );

        // T2: Create market with custom fee
        address market2 = factory.createMarketWithCustomFee(
            MUSDT,
            "Custom fee market test",
            50 * WAD,    // 50 USDT
            1.5e18,      // 1.5x odds
            0.02e18,     // 2% creator fee
            0,
            0
        );
        _check(market2 != address(0), "T2: createMarketWithCustomFee succeeds");

        // T3: Create market with future startTime and endTime
        uint256 futureStart = block.timestamp + 1 hours;
        uint256 futureEnd = block.timestamp + 24 hours;
        address market3 = factory.createMarket(
            MUSDT,
            "Timed market test",
            10 * WAD,
            3 * WAD,    // 3x odds
            futureStart,
            futureEnd
        );
        _check(
            ChallengerMarketV2(market3).startTime() == futureStart,
            "T3: startTime stored correctly"
        );
        _check(
            ChallengerMarketV2(market3).endTime() == futureEnd,
            "T3: endTime stored correctly"
        );

        // T4: MIN_COLLATERAL enforcement — should revert
        bool t4pass = false;
        try factory.createMarket(MUSDT, "Dust market", 0.5e18, 2 * WAD, 0, 0) {
            // Should not reach here
        } catch {
            t4pass = true;
        }
        _check(t4pass, "T4: MIN_COLLATERAL rejects 0.5 USDT collateral");

        // T5: Past startTime rejection
        bool t5pass = false;
        try factory.createMarket(MUSDT, "Past start", 10 * WAD, 2 * WAD, block.timestamp - 1, 0) {
            // Should not reach here
        } catch {
            t5pass = true;
        }
        _check(t5pass, "T5: past startTime rejected");

        // ============ TEST GROUP 2: Betting ============
        console.log("\n--- Test Group 2: Betting ---");

        // T6: CreatorCannotBet — deployer is creator of market1
        bool t6pass = false;
        usdt.approve(market1, type(uint256).max);
        try ChallengerMarketV2(market1).placeBet(10 * WAD) {
            // Should not reach here
        } catch {
            t6pass = true;
        }
        _check(t6pass, "T6: CreatorCannotBet guard works");

        // T7: Bet on timed market before startTime — should revert
        usdt.approve(market3, type(uint256).max);
        bool t7pass = false;
        try ChallengerMarketV2(market3).placeBet(1 * WAD) {
            // Should not reach here (startTime is in future)
        } catch {
            t7pass = true;
        }
        _check(t7pass, "T7: MarketNotStarted rejects early bet");

        // ============ TEST GROUP 3: Resolve + Approve + Claim ============
        console.log("\n--- Test Group 3: Resolve + Approve + Claim ---");

        // T8: Resolve market1 as CreatorWins
        factory.resolveMarket(market1, IChallengerMarketV2.Outcome.CreatorWins);
        _check(
            ChallengerMarketV2(market1).state() == IChallengerMarketV2.State.PendingApproval,
            "T8: resolveMarket sets PendingApproval"
        );
        _check(
            ChallengerMarketV2(market1).resolvedAt() > 0,
            "T8: resolvedAt is set"
        );

        // T9: Approve payout (PAYOUT_TIMELOCK = 0, so immediate)
        factory.approvePayout(market1);
        _check(
            ChallengerMarketV2(market1).state() == IChallengerMarketV2.State.Approved,
            "T9: approvePayout sets Approved"
        );

        // T10: Creator claims (no bets, gets back collateral)
        uint256 balBefore = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(market1).claim();
        uint256 balAfter = usdt.balanceOf(msg.sender);
        _check(balAfter > balBefore, "T10: creator claim receives tokens");
        _check(
            balAfter - balBefore == 100 * WAD,
            "T10: creator gets full collateral back (no bets)"
        );

        // T11: Double claim should revert
        bool t11pass = false;
        try ChallengerMarketV2(market1).claim() {
            // Should not reach here
        } catch {
            t11pass = true;
        }
        _check(t11pass, "T11: double claim reverts");

        // ============ TEST GROUP 4: Reject + Refund ============
        console.log("\n--- Test Group 4: Reject + Refund ---");

        // T12: Resolve market2, then reject
        factory.resolveMarket(market2, IChallengerMarketV2.Outcome.ChallengersWin);
        _check(
            ChallengerMarketV2(market2).state() == IChallengerMarketV2.State.PendingApproval,
            "T12: market2 PendingApproval"
        );

        factory.rejectPayout(market2, "Test rejection");
        _check(
            ChallengerMarketV2(market2).state() == IChallengerMarketV2.State.Rejected,
            "T12: rejectPayout sets Rejected"
        );

        // T13: Creator refund after rejection
        uint256 balBefore2 = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(market2).refund();
        uint256 balAfter2 = usdt.balanceOf(msg.sender);
        _check(balAfter2 - balBefore2 == 50 * WAD, "T13: creator refund = collateral after reject");

        // T14: Double refund should revert
        bool t14pass = false;
        try ChallengerMarketV2(market2).refund() {
            // Should not reach here
        } catch {
            t14pass = true;
        }
        _check(t14pass, "T14: double refund reverts");

        // ============ TEST GROUP 5: Cancel + Refund ============
        console.log("\n--- Test Group 5: Cancel + Refund ---");

        // T15: Cancel market3 (timed market)
        factory.cancelMarket(market3);
        _check(
            ChallengerMarketV2(market3).state() == IChallengerMarketV2.State.Cancelled,
            "T15: cancelMarket sets Cancelled"
        );

        // T16: Creator refund after cancel
        uint256 balBefore3 = usdt.balanceOf(msg.sender);
        ChallengerMarketV2(market3).refund();
        uint256 balAfter3 = usdt.balanceOf(msg.sender);
        _check(balAfter3 - balBefore3 == 10 * WAD, "T16: creator refund = collateral after cancel");

        // ============ TEST GROUP 6: View Functions ============
        console.log("\n--- Test Group 6: View Functions ---");

        uint256 count = factory.getMarketsCount();
        _check(count >= 24, "T17: getMarketsCount includes new markets");

        address[] memory paginated = factory.getMarketsPaginated(count - 3, 3);
        _check(paginated.length == 3, "T18: getMarketsPaginated returns correct count");
        _check(paginated[0] == market1, "T18: pagination returns correct market");

        address[] memory userMkts = factory.getUserMarkets(msg.sender);
        _check(userMkts.length >= 3, "T19: getUserMarkets returns creator's markets");

        _check(factory.isMarket(market1), "T20: isMarket returns true for created market");
        _check(!factory.isMarket(address(0xdead)), "T20: isMarket returns false for random address");

        // ============ TEST GROUP 7: Admin Functions ============
        console.log("\n--- Test Group 7: Admin Functions ---");

        // T21: Already tested as resolver/owner above. Check constants.
        _check(factory.MIN_COLLATERAL() == 1e18, "T21: MIN_COLLATERAL = 1e18");
        _check(factory.PAYOUT_TIMELOCK() == 0, "T22: PAYOUT_TIMELOCK = 0");
        _check(factory.MAX_PLATFORM_FEE() == 0.1e18, "T23: MAX_PLATFORM_FEE = 10%");
        _check(factory.MAX_CREATOR_FEE() == 0.05e18, "T24: MAX_CREATOR_FEE = 5%");

        // T25: Market implementation correct
        _check(
            factory.getMarketImplementation() == 0x7Da51C06f8f1CF70b891E0aCB889ACa99D57AA6E,
            "T25: market impl = newly deployed"
        );

        vm.stopBroadcast();

        // ============ SUMMARY ============
        console.log("\n=== TEST SUMMARY ===");
        console.log("Passed:", passed);
        console.log("Failed:", failed);
        console.log("Total:", passed + failed);
        if (failed == 0) {
            console.log("RESULT: ALL TESTS PASSED");
        } else {
            console.log("RESULT: SOME TESTS FAILED");
        }
    }

    function _check(bool condition, string memory label) internal {
        if (condition) {
            console.log(unicode"  ✅", label);
            passed++;
        } else {
            console.log(unicode"  ❌ FAIL:", label);
            failed++;
        }
    }
}
