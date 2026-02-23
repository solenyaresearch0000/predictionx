// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {IChallengerMarketV2} from "../src/interfaces/IChallengerMarketV2.sol";
import {ERC20Mock} from "./mocks/ERC20Mock.sol";

/// @title ChallengerMarketV2TimestampsTest
/// @notice Tests for market startTime / endTime enforcement
contract ChallengerMarketV2TimestampsTest is Test {
    uint256 constant WAD        = 1e18;
    uint256 constant COLLATERAL = 1000e18;
    uint256 constant ODDS       = 1.5e18;
    uint256 constant BET        = 10e18;

    ChallengerFactoryV2 public factory;
    ERC20Mock           public token;

    address public resolver     = makeAddr("resolver");
    address public creator      = makeAddr("creator");
    address public feeRecipient = makeAddr("feeRecipient");
    address public bettor       = makeAddr("bettor");

    function setUp() public {
        token = new ERC20Mock("Mock USDT", "mUSDT", 18);

        ChallengerFactoryV2 factoryImpl = new ChallengerFactoryV2();
        ChallengerMarketV2  marketImpl  = new ChallengerMarketV2();

        bytes memory initData = abi.encodeWithSelector(
            ChallengerFactoryV2.initialize.selector,
            feeRecipient,
            address(marketImpl)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(factoryImpl), initData);
        factory = ChallengerFactoryV2(address(proxy));

        factory.setResolver(resolver, true);
        factory.setAllowedToken(address(token), true);

        token.mint(creator, 1_000_000e18);
        token.mint(bettor, 1_000_000e18);
    }

    // ── Helpers ────────────────────────────────────────────────────────────

    function _createMarket(uint256 startTime_, uint256 endTime_)
        internal returns (ChallengerMarketV2)
    {
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        address m = factory.createMarket(address(token), "Will X happen?", COLLATERAL, ODDS, startTime_, endTime_);
        vm.stopPrank();
        return ChallengerMarketV2(m);
    }

    function _placeBet(ChallengerMarketV2 market, uint256 amount) internal {
        vm.startPrank(bettor);
        token.approve(address(market), amount);
        market.placeBet(amount);
        vm.stopPrank();
    }

    // ── startTime / endTime stored correctly ───────────────────────────────

    function test_TimestampsStoredOnCreate() public {
        uint256 start = block.timestamp + 1 hours;
        uint256 end_  = block.timestamp + 2 days;
        ChallengerMarketV2 m = _createMarket(start, end_);
        assertEq(m.startTime(), start);
        assertEq(m.endTime(),   end_);
    }

    function test_ZeroTimestamps_NoRestriction() public {
        ChallengerMarketV2 m = _createMarket(0, 0);
        assertEq(m.startTime(), 0);
        assertEq(m.endTime(),   0);
        // Betting should work right away
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    // ── startTime enforcement ───────────────────────────────────────────────

    function test_RevertBet_BeforeStartTime() public {
        uint256 start = block.timestamp + 1 hours;
        uint256 end_  = block.timestamp + 2 days;
        ChallengerMarketV2 m = _createMarket(start, end_);

        vm.startPrank(bettor);
        token.approve(address(m), BET);
        vm.expectRevert(IChallengerMarketV2.MarketNotStarted.selector);
        m.placeBet(BET);
        vm.stopPrank();
    }

    function test_BetSucceeds_ExactlyAtStartTime() public {
        uint256 start = block.timestamp + 1 hours;
        uint256 end_  = block.timestamp + 2 days;
        ChallengerMarketV2 m = _createMarket(start, end_);

        vm.warp(start); // jump to exactly startTime
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    function test_BetSucceeds_AfterStartTime() public {
        uint256 start = block.timestamp + 1 hours;
        uint256 end_  = block.timestamp + 2 days;
        ChallengerMarketV2 m = _createMarket(start, end_);

        vm.warp(start + 30 minutes);
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    // ── endTime enforcement ─────────────────────────────────────────────────

    function test_RevertBet_AfterEndTime() public {
        uint256 end_ = block.timestamp + 1 days;
        ChallengerMarketV2 m = _createMarket(0, end_);

        vm.warp(end_ + 1 seconds);
        vm.startPrank(bettor);
        token.approve(address(m), BET);
        vm.expectRevert(IChallengerMarketV2.MarketEnded.selector);
        m.placeBet(BET);
        vm.stopPrank();
    }

    function test_BetSucceeds_BeforeEndTime() public {
        uint256 end_ = block.timestamp + 1 days;
        ChallengerMarketV2 m = _createMarket(0, end_);

        vm.warp(end_ - 1 seconds);
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    function test_BetSucceeds_WithinBothBounds() public {
        uint256 start = block.timestamp + 1 hours;
        uint256 end_  = block.timestamp + 2 days;
        ChallengerMarketV2 m = _createMarket(start, end_);

        vm.warp(start + 6 hours);
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    // ── Validation on create ────────────────────────────────────────────────

    function test_RevertCreate_EndTimeInPast() public {
        uint256 pastEnd = block.timestamp; // == current timestamp, not future
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        vm.expectRevert(ChallengerFactoryV2.InvalidTime.selector);
        factory.createMarket(address(token), "Bad market", COLLATERAL, ODDS, 0, pastEnd);
        vm.stopPrank();
    }

    function test_RevertCreate_StartAfterEnd() public {
        uint256 start = block.timestamp + 2 days;
        uint256 end_  = block.timestamp + 1 days;
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        vm.expectRevert(ChallengerFactoryV2.InvalidTime.selector);
        factory.createMarket(address(token), "Bad market", COLLATERAL, ODDS, start, end_);
        vm.stopPrank();
    }

    function test_RevertCreate_StartEqualsEnd() public {
        uint256 t = block.timestamp + 1 days;
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        vm.expectRevert(ChallengerFactoryV2.InvalidTime.selector);
        factory.createMarket(address(token), "Bad market", COLLATERAL, ODDS, t, t);
        vm.stopPrank();
    }

    function test_Create_StartWithoutEnd() public {
        // startTime set, endTime = 0 → no betting deadline
        uint256 start = block.timestamp + 1 hours;
        ChallengerMarketV2 m = _createMarket(start, 0);
        assertEq(m.startTime(), start);
        assertEq(m.endTime(), 0);

        vm.warp(start);
        _placeBet(m, BET);
        assertGt(m.totalBets(), 0);
    }

    // ── Resolve works after endTime ─────────────────────────────────────────

    function test_ResolveAfterEndTime_Works() public {
        uint256 end_ = block.timestamp + 1 days;
        ChallengerMarketV2 m = _createMarket(0, end_);

        // Place bet before end
        _placeBet(m, BET);

        // Warp past endTime, resolve should still work
        vm.warp(end_ + 1 hours);
        vm.prank(resolver);
        factory.resolveMarket(address(m), IChallengerMarketV2.Outcome.CreatorWins);
        assertEq(uint8(m.state()), uint8(IChallengerMarketV2.State.PendingApproval));
    }
}
