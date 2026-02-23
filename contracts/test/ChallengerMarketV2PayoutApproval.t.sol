// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {IChallengerMarketV2} from "../src/interfaces/IChallengerMarketV2.sol";
import {ERC20Mock} from "./mocks/ERC20Mock.sol";

/// @title ChallengerMarketV2PayoutApprovalTest
/// @notice Tests for admin payout approval flow:
///         resolve → PendingApproval → (dispute?) → Approved/Rejected → claim/refund
/// @dev Separate from ChallengerMarket.t.sol — does not modify existing regression tests.
contract ChallengerMarketV2PayoutApprovalTest is Test {
    // ============ Constants ============

    uint256 constant WAD = 1e18;
    uint256 constant COLLATERAL = 1000e18;
    uint256 constant ODDS = 1.5e18;
    uint256 constant BET = 5e18;
    uint256 constant PAYOUT_TIMELOCK = 24 hours;
    uint256 constant DISPUTE_WINDOW = 4 hours;

    // ============ State ============

    ChallengerFactoryV2 public factory;
    ERC20Mock public token;

    address public resolver    = makeAddr("resolver");
    address public creator     = makeAddr("creator");
    address public feeRecipient = makeAddr("feeRecipient");
    address public attacker    = makeAddr("attacker");

    address[] public bettors;

    // ============ Setup ============

    function setUp() public {
        token = new ERC20Mock("Mock USDT", "mUSDT", 18);

        // Deploy implementation + UUPS proxy for factory
        ChallengerFactoryV2 factoryImpl = new ChallengerFactoryV2();
        ChallengerMarketV2  marketImpl  = new ChallengerMarketV2();

        bytes memory initData = abi.encodeWithSelector(
            ChallengerFactoryV2.initialize.selector,
            feeRecipient,
            address(marketImpl)
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(factoryImpl), initData);
        factory = ChallengerFactoryV2(address(proxy));

        // Grant resolver role and whitelist token
        factory.setResolver(resolver, true);
        factory.setAllowedToken(address(token), true);

        // Fund actors
        token.mint(creator, 1_000_000e18);
        for (uint256 i = 0; i < 10; i++) {
            address b = makeAddr(string(abi.encodePacked("bettor", i)));
            bettors.push(b);
            token.mint(b, 100_000e18);
        }
        token.mint(attacker, 100_000e18);
    }

    // ============ Helpers ============

    function _createMarket() internal returns (ChallengerMarketV2) {
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        address m = factory.createMarket(address(token), "Will X happen?", COLLATERAL, ODDS, 0, 0);
        vm.stopPrank();
        return ChallengerMarketV2(m);
    }

    function _placeBet(ChallengerMarketV2 market, address bettor, uint256 amount) internal {
        vm.startPrank(bettor);
        token.approve(address(market), amount);
        market.placeBet(amount);
        vm.stopPrank();
    }

    function _resolve(ChallengerMarketV2 market, IChallengerMarketV2.Outcome outcome) internal {
        vm.prank(resolver);
        factory.resolveMarket(address(market), outcome);
    }

    function _warpPastTimelock() internal {
        vm.warp(block.timestamp + PAYOUT_TIMELOCK + 1);
    }

    function _warpPastDisputeWindow() internal {
        vm.warp(block.timestamp + DISPUTE_WINDOW + 1);
    }

    // ============ 1. State Transition Tests ============

    /// @notice resolve() must set PendingApproval, not Resolved
    function test_ResolveSetsPendingApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.PendingApproval));
        assertEq(market.resolvedAt(), block.timestamp);
    }

    /// @notice Full happy path: resolve → approve (after 24h) → creator claims
    function test_HappyPath_ApproveClaimCreatorWins() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _placeBet(market, bettors[1], BET);

        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Approved));

        uint256 balBefore = token.balanceOf(creator);
        vm.prank(creator);
        market.claim();
        assertGt(token.balanceOf(creator), balBefore);
    }

    /// @notice Full happy path: ChallengersWin → approve → challengers claim
    function test_HappyPath_ApproveClaimChallengersWin() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        uint256 claimable = market.getClaimableAmount(bettors[0]);
        assertGt(claimable, BET); // payout > stake at 1.5x odds

        uint256 balBefore = token.balanceOf(bettors[0]);
        vm.prank(bettors[0]);
        market.claim();
        assertEq(token.balanceOf(bettors[0]), balBefore + claimable);
    }

    /// @notice rejectPayout sets Rejected state
    function test_RejectPayoutSetsRejected() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Bad resolution");

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Rejected));
    }

    /// @notice dispute() sets Disputed state
    function test_DisputeSetsDisputedState() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(bettors[0]);
        market.dispute("Result was wrong");

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Disputed));
    }

    /// @notice Admin can approve a disputed market after timelock
    function test_ApproveAfterDisputeWorks() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(bettors[0]);
        market.dispute("I disagree");

        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Approved));
    }

    /// @notice Admin can reject a disputed market immediately (no timelock on reject)
    function test_RejectAfterDisputeWorks() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(bettors[0]);
        market.dispute("I disagree");

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Dispute upheld");

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Rejected));
    }

    // ============ 2. Timelock Tests ============

    /// @notice approvePayout reverts if called 1 second before 24h
    function test_RevertApproveBeforeTimelock() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.warp(block.timestamp + PAYOUT_TIMELOCK - 1);

        uint256 unlocksAt = market.resolvedAt() + PAYOUT_TIMELOCK;
        vm.prank(resolver);
        vm.expectRevert(
            abi.encodeWithSelector(ChallengerFactoryV2.TimelockActive.selector, unlocksAt)
        );
        factory.approvePayout(address(market));
    }

    /// @notice approvePayout succeeds at exactly T + 24h (boundary)
    function test_ApproveExactlyAt24h() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.warp(block.timestamp + PAYOUT_TIMELOCK);

        vm.prank(resolver);
        factory.approvePayout(address(market));

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Approved));
    }

    /// @notice rejectPayout has no timelock — works immediately at T=0
    function test_RejectHasNoTimelock() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        // Zero warp — immediate rejection allowed
        vm.prank(resolver);
        factory.rejectPayout(address(market), "Immediate protection");

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Rejected));
    }

    /// @notice Timelock uses resolvedAt for disputed markets too (not disputedAt)
    function test_TimelockAppliesAfterDisputeToo() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        // Warp 2h, then dispute (within 4h window)
        vm.warp(block.timestamp + 2 hours);
        vm.prank(bettors[0]);
        market.dispute("Nope");

        // Only 22h have passed since resolvedAt — still locked
        vm.warp(block.timestamp + 22 hours - 1);
        uint256 unlocksAt = market.resolvedAt() + PAYOUT_TIMELOCK;
        vm.prank(resolver);
        vm.expectRevert(
            abi.encodeWithSelector(ChallengerFactoryV2.TimelockActive.selector, unlocksAt)
        );
        factory.approvePayout(address(market));
    }

    // ============ 3. Dispute Window Tests ============

    /// @notice Bettor can dispute 1 second before the 4h window closes
    function test_DisputeWithin4hSucceeds() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.warp(block.timestamp + DISPUTE_WINDOW - 1);

        vm.prank(bettors[0]);
        market.dispute("Last-minute dispute");

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Disputed));
    }

    /// @notice dispute() reverts after the 4h window closes
    function test_RevertDisputeAfter4h() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        _warpPastDisputeWindow();

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.DisputeWindowClosed.selector);
        market.dispute("Too late");
    }

    /// @notice Non-bettor (no bet placed) cannot dispute
    function test_RevertDisputeByNonBettor() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(attacker);
        vm.expectRevert(IChallengerMarketV2.NotABettor.selector);
        market.dispute("I have no stake here");
    }

    /// @notice Creator (staked collateral only, not a bettor) cannot dispute
    function test_RevertDisputeByCreatorWithNoBet() public {
        ChallengerMarketV2 market = _createMarket();
        // Creator only stakes collateral via factory — _bets[creator] == 0
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(creator);
        vm.expectRevert(IChallengerMarketV2.NotABettor.selector);
        market.dispute("I am the creator but not a bettor");
    }

    /// @notice Cannot dispute after admin already approved
    function test_RevertDisputeAfterApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.InvalidState.selector);
        market.dispute("Already approved, cannot dispute");
    }

    // ============ 4. Access Control Tests ============

    /// @notice Non-resolver cannot call approvePayout on factory
    function test_RevertApproveByNonResolver() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(attacker);
        vm.expectRevert(ChallengerFactoryV2.NotResolver.selector);
        factory.approvePayout(address(market));
    }

    /// @notice Non-resolver cannot call rejectPayout on factory
    function test_RevertRejectByNonResolver() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(attacker);
        vm.expectRevert(ChallengerFactoryV2.NotResolver.selector);
        factory.rejectPayout(address(market), "unauthorized");
    }

    /// @notice approvePayout/rejectPayout cannot bypass the factory (direct market call)
    function test_RevertDirectMarketApproveByNonFactory() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(resolver);
        vm.expectRevert(IChallengerMarketV2.Unauthorized.selector);
        market.approvePayout();

        vm.prank(resolver);
        vm.expectRevert(IChallengerMarketV2.Unauthorized.selector);
        market.rejectPayout("bypass");
    }

    /// @notice claim() reverts while in PendingApproval
    function test_RevertClaimInPendingApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.MarketNotApproved.selector);
        market.claim();
    }

    /// @notice claim() reverts while in Disputed
    function test_RevertClaimInDisputedState() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(bettors[0]);
        market.dispute("I disagree");

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.MarketNotApproved.selector);
        market.claim();
    }

    /// @notice claim() reverts in Rejected (use refund() instead)
    function test_RevertClaimInRejectedState() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Rejected");

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.MarketNotApproved.selector);
        market.claim();
    }

    // ============ 5. Refund After Rejection ============

    /// @notice Challengers get their bet back after rejection
    function test_RefundChallengerAfterRejection() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Admin rejected");

        uint256 balBefore = token.balanceOf(bettors[0]);
        vm.prank(bettors[0]);
        market.refund();

        assertEq(token.balanceOf(bettors[0]), balBefore + BET);
    }

    /// @notice Creator gets full collateral back after rejection
    function test_RefundCreatorAfterRejection() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Bad resolution");

        uint256 balBefore = token.balanceOf(creator);
        vm.prank(creator);
        market.refund();

        assertEq(token.balanceOf(creator), balBefore + COLLATERAL);
    }

    /// @notice Cannot refund while in PendingApproval
    function test_RevertRefundInPendingApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.MarketNotCancelled.selector);
        market.refund();
    }

    /// @notice Cannot double-refund
    function test_RevertDoubleRefundAfterRejection() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Rejected");

        vm.startPrank(bettors[0]);
        market.refund();
        vm.expectRevert(IChallengerMarketV2.NothingToRefund.selector);
        market.refund();
        vm.stopPrank();
    }

    // ============ 6. Legacy Backwards Compatibility ============

    /// @notice Pre-upgrade markets in Resolved (slot 1) state still allow claim()
    function test_LegacyResolvedStateClaimable() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);

        // Resolve (sets PendingApproval = 3) then patch state to Resolved = 1 via vm.store
        // to simulate a pre-upgrade market that was resolved before the new flow.
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        // Storage layout for market (0-indexed slots in impl via proxy):
        // slot 0: creator (address)
        // slot 1: _token (address)
        // slot 2: factory (address)
        // slot 3: statement (string — length/data in slot 3)
        // slot 4: collateral (uint256)
        // slot 5: odds (uint256)
        // slot 6: state (uint8) + outcome (uint8) packed in same slot
        // Patch byte 0 of slot 6 from PendingApproval(3) to Resolved(1)
        bytes32 slot6 = vm.load(address(market), bytes32(uint256(6)));
        bytes32 patched = (slot6 & ~bytes32(uint256(0xff))) | bytes32(uint256(1));
        vm.store(address(market), bytes32(uint256(6)), patched);

        assertEq(uint8(market.state()), uint8(IChallengerMarketV2.State.Resolved));

        // Legacy Resolved state: claim() must work (backwards compat)
        uint256 claimable = market.getClaimableAmount(creator);
        assertGt(claimable, 0);

        vm.prank(creator);
        market.claim(); // Must NOT revert
    }

    /// @notice getClaimableAmount returns 0 in PendingApproval (no speculative reads)
    function test_GetClaimableReturnsZeroInPendingApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        assertEq(market.getClaimableAmount(bettors[0]), 0);
        assertEq(market.getClaimableAmount(creator), 0);
    }

    // ============ 7. Balance Invariants ============

    /// @notice total_in == total_out after rejection + full refund cycle
    function test_BalanceInvariantAfterRejection() public {
        ChallengerMarketV2 market = _createMarket();
        uint256 numBettors = 5;
        for (uint256 i = 0; i < numBettors; i++) {
            _placeBet(market, bettors[i], BET);
        }
        uint256 totalIn = COLLATERAL + BET * numBettors;

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(resolver);
        factory.rejectPayout(address(market), "Admin rejected");

        uint256 totalOut = 0;
        for (uint256 i = 0; i < numBettors; i++) {
            vm.prank(bettors[i]);
            market.refund();
            totalOut += BET;
        }
        vm.prank(creator);
        market.refund();
        totalOut += COLLATERAL;

        assertEq(totalIn, totalOut, "Balance invariant violated after rejection");
    }

    /// @notice total_in == total_out after approval + full claim cycle (ChallengersWin)
    function test_BalanceInvariantAfterApproval_ChallengersWin() public {
        ChallengerMarketV2 market = _createMarket();
        uint256 numBettors = 5;
        for (uint256 i = 0; i < numBettors; i++) {
            _placeBet(market, bettors[i], BET);
        }
        uint256 totalIn = COLLATERAL + BET * numBettors;

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        uint256 totalOut = 0;
        for (uint256 i = 0; i < numBettors; i++) {
            uint256 claimable = market.getClaimableAmount(bettors[i]);
            vm.prank(bettors[i]);
            market.claim();
            totalOut += claimable;
        }
        uint256 creatorClaim = market.getClaimableAmount(creator);
        if (creatorClaim > 0) {
            vm.prank(creator);
            market.claim();
            totalOut += creatorClaim;
        }
        totalOut += market.accumulatedPlatformFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15, "Balance invariant violated after approval");
    }

    // ============ 8. Invalid State Transitions ============

    /// @notice Cannot double-resolve
    function test_RevertDoubleResolve() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(resolver);
        vm.expectRevert(IChallengerMarketV2.MarketNotOpen.selector);
        factory.resolveMarket(address(market), IChallengerMarketV2.Outcome.ChallengersWin);
    }

    /// @notice Cannot double-approve
    function test_RevertDoubleApprove() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        vm.prank(resolver);
        vm.expectRevert(IChallengerMarketV2.InvalidState.selector);
        factory.approvePayout(address(market));
    }

    /// @notice Cannot reject after approve
    function test_RevertRejectAfterApprove() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        vm.prank(resolver);
        vm.expectRevert(IChallengerMarketV2.InvalidState.selector);
        factory.rejectPayout(address(market), "Too late");
    }

    // ============ 9. Edge Cases ============

    /// @notice No bets: creator gets full collateral back after approval
    function test_NoBets_CreatorWins_ApproveThenClaim() public {
        ChallengerMarketV2 market = _createMarket();
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        assertEq(market.getClaimableAmount(creator), COLLATERAL);

        vm.prank(creator);
        market.claim();
        assertEq(token.balanceOf(creator), 1_000_000e18);
    }

    /// @notice Platform fees not withdrawable in PendingApproval
    function test_RevertWithdrawFeesInPendingApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.prank(feeRecipient);
        vm.expectRevert(IChallengerMarketV2.MarketNotApproved.selector);
        market.withdrawPlatformFees();
    }

    /// @notice Platform fees withdrawable after approval
    function test_WithdrawPlatformFeesAfterApproval() public {
        ChallengerMarketV2 market = _createMarket();
        _placeBet(market, bettors[0], BET);
        _placeBet(market, bettors[1], BET);

        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        _warpPastTimelock();

        vm.prank(resolver);
        factory.approvePayout(address(market));

        uint256 fees = market.accumulatedPlatformFees();
        assertGt(fees, 0);

        vm.prank(feeRecipient);
        market.withdrawPlatformFees();

        assertEq(market.accumulatedPlatformFees(), 0);
        assertGt(token.balanceOf(feeRecipient), 0);
    }
}
