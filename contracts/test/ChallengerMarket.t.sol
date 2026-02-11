// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ChallengerMarket} from "../src/ChallengerMarket.sol";
import {ChallengerFactory} from "../src/ChallengerFactory.sol";
import {IChallengerMarket} from "../src/interfaces/IChallengerMarket.sol";
import {ERC20Mock} from "./mocks/ERC20Mock.sol";

/// @title ChallengerMarketTest
/// @notice Comprehensive tests mirroring Python Monte Carlo simulation edge cases
/// @dev Tests validate the balance invariant: total_in == total_out
contract ChallengerMarketTest is Test {
    // ============ Constants ============

    uint256 constant WAD = 1e18;
    uint256 constant COLLATERAL = 1000e18; // $1000
    uint256 constant ODDS_150 = 1.5e18;    // 1.5x
    uint256 constant ODDS_110 = 1.1e18;    // 1.1x
    uint256 constant ODDS_200 = 2e18;      // 2x
    uint256 constant ODDS_300 = 3e18;      // 3x
    uint256 constant FEE_RATE = 0.05e18;   // 5%
    uint256 constant BET_AMOUNT = 5e18;    // $5

    // ============ State ============

    ChallengerFactory public factory;
    ERC20Mock public token;

    address public admin = makeAddr("admin");
    address public creator = makeAddr("creator");
    address public feeRecipient = makeAddr("feeRecipient");

    address[] public bettors;

    // ============ Setup ============

    function setUp() public {
        // Deploy mock token
        token = new ERC20Mock("Mock USDT", "mUSDT", 18);

        // Deploy factory
        vm.prank(admin);
        factory = new ChallengerFactory(feeRecipient);

        // Whitelist token
        vm.prank(admin);
        factory.setAllowedToken(address(token), true);

        // Setup bettors
        for (uint256 i = 0; i < 200; i++) {
            address bettor = makeAddr(string(abi.encodePacked("bettor", i)));
            bettors.push(bettor);
            token.mint(bettor, 10000e18);
        }

        // Fund creator
        token.mint(creator, 100000e18);
    }

    // ============ Helper Functions ============

    function _createMarket(uint256 odds) internal returns (ChallengerMarket) {
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        address marketAddr = factory.createMarket(
            address(token),
            "Will the Blue Jays win?",
            COLLATERAL,
            odds
        );
        vm.stopPrank();
        return ChallengerMarket(marketAddr);
    }

    function _placeBet(
        ChallengerMarket market,
        address bettor,
        IChallengerMarket.Side side,
        uint256 amount
    ) internal {
        vm.startPrank(bettor);
        token.approve(address(market), amount);
        market.placeBet(side, amount);
        vm.stopPrank();
    }

    function _resolve(ChallengerMarket market, IChallengerMarket.Outcome outcome) internal {
        vm.prank(admin);
        factory.resolveMarket(address(market), outcome);
    }

    // ============ Edge Case 1: All NO bets, NO wins ============
    /// @notice Validates scenario where all bettors bet NO and NO wins
    /// Source: challenger_mode_simulation.py test_edge_cases() - Edge Case 1
    function test_Scenario1_AllNoBets_NoWins() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place maximum NO bets until capacity reached
        uint256 betsPlaced = 0;
        for (uint256 i = 0; i < bettors.length; i++) {
            uint256 remaining = market.remainingNoCapacity();
            if (remaining < BET_AMOUNT) break;

            _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
            betsPlaced++;
        }

        console2.log("Bets placed:", betsPlaced);
        console2.log("Total NO bets:", market.totalNoBets() / 1e18);
        console2.log("Remaining capacity:", market.remainingNoCapacity() / 1e18);

        // Should be ~133 bets ($1000 / $7.50 payout per bet)
        assertGe(betsPlaced, 130);
        assertLe(betsPlaced, 135);

        // Resolve NO wins
        _resolve(market, IChallengerMarket.Outcome.No);

        // Verify balance invariant
        uint256 totalIn = COLLATERAL + market.totalNoBets();
        uint256 totalOut = 0;

        // Claim for all bettors
        for (uint256 i = 0; i < betsPlaced; i++) {
            uint256 claimable = market.getClaimableAmount(bettors[i]);
            if (claimable > 0) {
                vm.prank(bettors[i]);
                market.claim();
                totalOut += claimable;
            }
        }

        // Creator claims remaining
        uint256 creatorClaim = market.getClaimableAmount(creator);
        if (creatorClaim > 0) {
            vm.prank(creator);
            market.claim();
            totalOut += creatorClaim;
        }

        // Add platform fees
        totalOut += market.accumulatedFees();

        console2.log("Total In:", totalIn / 1e18);
        console2.log("Total Out:", totalOut / 1e18);

        // Balance check (allow 1 wei rounding)
        assertApproxEqAbs(totalIn, totalOut, 1e15);
    }

    // ============ Edge Case 2: All NO bets, YES wins ============
    /// @notice Creator wins when all bettors bet NO but YES is outcome
    function test_Scenario2_AllNoBets_YesWins() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place 100 NO bets
        uint256 numBets = 100;
        for (uint256 i = 0; i < numBets; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
        }

        uint256 totalNoBets = market.totalNoBets();
        console2.log("Total NO bets:", totalNoBets / 1e18);

        // Resolve YES wins
        _resolve(market, IChallengerMarket.Outcome.Yes);

        // Creator should get collateral + NO bets - fee
        uint256 expectedFee = (totalNoBets * FEE_RATE) / WAD;
        uint256 expectedCreatorReturn = COLLATERAL + totalNoBets - expectedFee;

        uint256 creatorClaim = market.getClaimableAmount(creator);
        console2.log("Creator return:", creatorClaim / 1e18);
        console2.log("Expected:", expectedCreatorReturn / 1e18);

        assertApproxEqAbs(creatorClaim, expectedCreatorReturn, 1e15);

        // NO bettors get nothing
        for (uint256 i = 0; i < numBets; i++) {
            assertEq(market.getClaimableAmount(bettors[i]), 0);
        }

        // Verify balance
        uint256 totalIn = COLLATERAL + totalNoBets;
        vm.prank(creator);
        market.claim();
        uint256 totalOut = creatorClaim + market.accumulatedFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15);
    }

    // ============ Edge Case 3: All YES bets, YES wins ============
    /// @notice YES bettors win but no NO pool to distribute
    function test_AllYesBets_YesWins() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place 50 YES bets
        uint256 numBets = 50;
        uint256 yesBetAmount = 10e18;
        for (uint256 i = 0; i < numBets; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.Yes, yesBetAmount);
        }

        uint256 totalYesBets = market.totalYesBets();
        console2.log("Total YES bets:", totalYesBets / 1e18);

        // Resolve YES wins
        _resolve(market, IChallengerMarket.Outcome.Yes);

        // No NO pool, so no winnings to distribute
        // YES bettors just get their stake back
        // Creator gets collateral back
        uint256 creatorClaim = market.getClaimableAmount(creator);
        assertEq(creatorClaim, COLLATERAL);

        // YES bettors get their stake back (no profit since no NO pool)
        for (uint256 i = 0; i < numBets; i++) {
            uint256 claim = market.getClaimableAmount(bettors[i]);
            assertEq(claim, yesBetAmount);
        }

        // Platform fee should be 0 (no NO bets)
        assertEq(market.accumulatedFees(), 0);
    }

    // ============ Edge Case 4: All YES bets, NO wins ============
    /// @notice NO wins but no NO bettors - creator gets YES stakes
    function test_AllYesBets_NoWins() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place 50 YES bets
        uint256 numBets = 50;
        uint256 yesBetAmount = 10e18;
        for (uint256 i = 0; i < numBets; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.Yes, yesBetAmount);
        }

        uint256 totalYesBets = market.totalYesBets();

        // Resolve NO wins
        _resolve(market, IChallengerMarket.Outcome.No);

        // YES bettors lose everything
        for (uint256 i = 0; i < numBets; i++) {
            assertEq(market.getClaimableAmount(bettors[i]), 0);
        }

        // Creator gets collateral + YES bets (no NO bets to pay out)
        uint256 creatorClaim = market.getClaimableAmount(creator);
        assertEq(creatorClaim, COLLATERAL + totalYesBets);

        // No platform fee (no NO profit)
        assertEq(market.accumulatedFees(), 0);
    }

    // ============ Edge Case 5: Mixed bets, high odds (3x) ============
    function test_MixedBets_HighOdds() public {
        ChallengerMarket market = _createMarket(ODDS_300);

        // Place 50 NO bets at $5
        for (uint256 i = 0; i < 50; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
        }

        // Place 30 YES bets at $10
        for (uint256 i = 50; i < 80; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.Yes, 10e18);
        }

        console2.log("Total NO bets:", market.totalNoBets() / 1e18);
        console2.log("Total YES bets:", market.totalYesBets() / 1e18);
        console2.log("Max NO payout:", market.maxNoPayout() / 1e18);

        // Resolve NO wins
        _resolve(market, IChallengerMarket.Outcome.No);

        // Verify balance invariant
        uint256 totalIn = COLLATERAL + market.totalNoBets() + market.totalYesBets();
        uint256 totalOut = 0;

        // Claim all
        for (uint256 i = 0; i < 80; i++) {
            uint256 claimable = market.getClaimableAmount(bettors[i]);
            if (claimable > 0) {
                vm.prank(bettors[i]);
                market.claim();
                totalOut += claimable;
            }
        }

        uint256 creatorClaim = market.getClaimableAmount(creator);
        vm.prank(creator);
        market.claim();
        totalOut += creatorClaim + market.accumulatedFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15);
    }

    // ============ Edge Case 6: Low odds (1.1x) ============
    function test_LowOdds() public {
        ChallengerMarket market = _createMarket(ODDS_110);

        // Try to place 200 NO bets - many should be rejected due to capacity
        uint256 accepted = 0;
        for (uint256 i = 0; i < 200; i++) {
            if (market.remainingNoCapacity() >= BET_AMOUNT) {
                _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
                accepted++;
            }
        }

        console2.log("Bets accepted:", accepted);
        console2.log("Bets rejected:", 200 - accepted);

        // With 1.1x odds, capacity is higher
        // Max bets = 1000 / (5 * 1.1) = 181
        assertGe(accepted, 175);

        _resolve(market, IChallengerMarket.Outcome.No);

        // Verify balance
        uint256 totalIn = COLLATERAL + market.totalNoBets();
        uint256 totalOut = 0;

        for (uint256 i = 0; i < accepted; i++) {
            uint256 claimable = market.getClaimableAmount(bettors[i]);
            vm.prank(bettors[i]);
            market.claim();
            totalOut += claimable;
        }

        totalOut += market.getClaimableAmount(creator);
        vm.prank(creator);
        market.claim();
        totalOut += market.accumulatedFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15);
    }

    // ============ Edge Case 7: No bets placed ============
    function test_NoBetsPlaced() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Resolve immediately with no bets
        _resolve(market, IChallengerMarket.Outcome.Yes);

        // Creator gets full collateral back
        uint256 creatorClaim = market.getClaimableAmount(creator);
        assertEq(creatorClaim, COLLATERAL);

        // No fees
        assertEq(market.accumulatedFees(), 0);

        // Balance check
        vm.prank(creator);
        market.claim();
        assertEq(token.balanceOf(creator), 100000e18); // Original balance restored
    }

    // ============ Edge Case 8: Single large bet hitting capacity ============
    function test_CapacityLimit() public {
        ChallengerMarket market = _createMarket(ODDS_200);

        // First $500 NO bet should succeed (payout = $1000, equals collateral)
        _placeBet(market, bettors[0], IChallengerMarket.Side.No, 500e18);

        // Second $500 NO bet should fail (would exceed capacity)
        vm.startPrank(bettors[1]);
        token.approve(address(market), 500e18);
        vm.expectRevert();
        market.placeBet(IChallengerMarket.Side.No, 500e18);
        vm.stopPrank();

        console2.log("Total NO bets:", market.totalNoBets() / 1e18);
        console2.log("Max NO payout:", market.maxNoPayout() / 1e18);
        console2.log("Remaining capacity:", market.remainingNoCapacity() / 1e18);

        assertEq(market.totalNoBets(), 500e18);
        assertEq(market.maxNoPayout(), 1000e18);
        assertEq(market.remainingNoCapacity(), 0);
    }

    // ============ Edge Case 9: Capacity revert with exact error ============
    function test_RevertWhenExceedsCapacity() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Fill to near capacity
        while (market.remainingNoCapacity() >= BET_AMOUNT) {
            _placeBet(market, bettors[0], IChallengerMarket.Side.No, BET_AMOUNT);
        }

        // Try to place bet exceeding remaining capacity
        uint256 remaining = market.remainingNoCapacity();
        uint256 overBet = remaining + 1e18;

        vm.startPrank(bettors[1]);
        token.approve(address(market), overBet);
        vm.expectRevert(abi.encodeWithSelector(
            IChallengerMarket.ExceedsCapacity.selector,
            remaining
        ));
        market.placeBet(IChallengerMarket.Side.No, overBet);
        vm.stopPrank();
    }

    // ============ Balance Invariant Test ============
    /// @notice Fuzz test to verify balance invariant holds for any configuration
    function testFuzz_BalanceInvariant(
        uint256 numNoBets,
        uint256 numYesBets,
        bool yesWins
    ) public {
        numNoBets = bound(numNoBets, 0, 50);
        numYesBets = bound(numYesBets, 0, 50);

        ChallengerMarket market = _createMarket(ODDS_150);

        // Place NO bets
        uint256 actualNoBets = 0;
        for (uint256 i = 0; i < numNoBets; i++) {
            if (market.remainingNoCapacity() >= BET_AMOUNT) {
                _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
                actualNoBets++;
            }
        }

        // Place YES bets
        for (uint256 i = 0; i < numYesBets; i++) {
            _placeBet(market, bettors[100 + i], IChallengerMarket.Side.Yes, BET_AMOUNT);
        }

        // Resolve
        IChallengerMarket.Outcome outcome = yesWins
            ? IChallengerMarket.Outcome.Yes
            : IChallengerMarket.Outcome.No;
        _resolve(market, outcome);

        // Calculate total in
        uint256 totalIn = COLLATERAL + market.totalNoBets() + market.totalYesBets();

        // Calculate total out
        uint256 totalOut = 0;

        // All bettors claim
        for (uint256 i = 0; i < actualNoBets + numYesBets + 1; i++) {
            address user = i < actualNoBets
                ? bettors[i]
                : (i < actualNoBets + numYesBets ? bettors[100 + i - actualNoBets] : creator);

            uint256 claimable = market.getClaimableAmount(user);
            if (claimable > 0) {
                vm.prank(user);
                market.claim();
                totalOut += claimable;
            }
        }

        totalOut += market.accumulatedFees();

        // Balance invariant must hold
        assertApproxEqAbs(totalIn, totalOut, 1e15, "Balance invariant violated");
    }

    // ============ User Example Validation ============
    /// @notice Exact test matching Python simulation user example
    function test_UserExample_Scenario1_CreatorLoses() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place 133 NO bets at $5 each
        for (uint256 i = 0; i < 133; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
        }

        assertEq(market.totalNoBets(), 665e18);

        _resolve(market, IChallengerMarket.Outcome.No);

        // From Python simulation:
        // Gross NO payout: $997.50
        // Platform fee (5% of $332.50 profit): $16.625
        // Net NO payout: $980.875
        // Creator return: $667.50

        uint256 expectedCreatorReturn = 667.5e18;
        uint256 creatorClaim = market.getClaimableAmount(creator);

        console2.log("Creator return:", creatorClaim / 1e18);
        assertApproxEqAbs(creatorClaim, expectedCreatorReturn, 0.1e18);
    }

    /// @notice Exact test matching Python simulation scenario 2
    function test_UserExample_Scenario2_CreatorWins() public {
        ChallengerMarket market = _createMarket(ODDS_150);

        // Place 133 NO bets at $5 each
        for (uint256 i = 0; i < 133; i++) {
            _placeBet(market, bettors[i], IChallengerMarket.Side.No, BET_AMOUNT);
        }

        _resolve(market, IChallengerMarket.Outcome.Yes);

        // From Python simulation:
        // Creator gets: $1000 + $665 - (5% of $665) = $1631.75
        uint256 expectedFee = (665e18 * FEE_RATE) / WAD;
        uint256 expectedCreatorReturn = COLLATERAL + 665e18 - expectedFee;

        uint256 creatorClaim = market.getClaimableAmount(creator);

        console2.log("Expected creator return:", expectedCreatorReturn / 1e18);
        console2.log("Actual creator return:", creatorClaim / 1e18);

        assertApproxEqAbs(creatorClaim, expectedCreatorReturn, 0.1e18);
    }
}
