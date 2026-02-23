// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {IChallengerMarketV2} from "../src/interfaces/IChallengerMarketV2.sol";
import {ERC20Mock} from "./mocks/ERC20Mock.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

/// @title ChallengerMarketV2Test
/// @notice Tests for challenger-only market (no YES voting, static odds)
contract ChallengerMarketV2Test is Test {
    uint256 constant WAD = 1e18;
    uint256 constant COLLATERAL = 1000e18;
    uint256 constant ODDS_150 = 1.5e18;
    uint256 constant ODDS_200 = 2e18;
    uint256 constant ODDS_300 = 3e18;
    uint256 constant FEE_RATE = 0.05e18;
    uint256 constant BET_AMOUNT = 5e18;

    ChallengerFactoryV2 public factory;
    ERC20Mock public token;

    address public admin = makeAddr("admin");
    address public creator = makeAddr("creator");
    address public feeRecipient = makeAddr("feeRecipient");
    address[] public bettors;

    function setUp() public {
        token = new ERC20Mock("Mock USDT", "mUSDT", 18);

        // Deploy factory via UUPS proxy
        vm.startPrank(admin);
        ChallengerFactoryV2 factoryImpl = new ChallengerFactoryV2();
        ChallengerMarketV2 marketImpl = new ChallengerMarketV2();

        bytes memory initData = abi.encodeWithSelector(
            ChallengerFactoryV2.initialize.selector,
            feeRecipient,
            address(marketImpl)
        );
        factory = ChallengerFactoryV2(address(new ERC1967Proxy(address(factoryImpl), initData)));

        factory.setAllowedToken(address(token), true);
        vm.stopPrank();

        // Setup bettors
        for (uint256 i = 0; i < 200; i++) {
            address bettor = makeAddr(string(abi.encodePacked("bettor", i)));
            bettors.push(bettor);
            token.mint(bettor, 10000e18);
        }

        token.mint(creator, 100000e18);
    }

    function _createMarket(uint256 odds_) internal returns (ChallengerMarketV2) {
        vm.startPrank(creator);
        token.approve(address(factory), COLLATERAL);
        address marketAddr = factory.createMarket(address(token), "Will BTC hit $200k?", COLLATERAL, odds_, 0, 0);
        vm.stopPrank();
        return ChallengerMarketV2(marketAddr);
    }

    function _placeBet(ChallengerMarketV2 market, address bettor, uint256 amount) internal {
        vm.startPrank(bettor);
        token.approve(address(market), amount);
        market.placeBet(amount);
        vm.stopPrank();
    }

    function _resolve(ChallengerMarketV2 market, IChallengerMarketV2.Outcome outcome_) internal {
        vm.prank(admin);
        factory.resolveMarket(address(market), outcome_);
        // Warp past the 24h timelock and approve so existing tests reach claimable state
        vm.warp(block.timestamp + 24 hours + 1);
        vm.prank(admin);
        factory.approvePayout(address(market));
    }

    // ============ Basic Tests ============

    function test_CreateMarket() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        assertEq(market.creator(), creator);
        assertEq(market.collateral(), COLLATERAL);
        assertEq(market.odds(), ODDS_150);
        assertEq(uint256(market.state()), uint256(IChallengerMarketV2.State.Open));
        assertEq(uint256(market.outcome()), uint256(IChallengerMarketV2.Outcome.None));
        assertEq(market.totalBets(), 0);
    }

    function test_PlaceBet() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        _placeBet(market, bettors[0], BET_AMOUNT);
        assertEq(market.totalBets(), BET_AMOUNT);
        assertEq(market.getBet(bettors[0]), BET_AMOUNT);
    }

    // ============ Challengers Win ============

    function test_ChallengersWin_FixedOddsPayout() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        for (uint256 i = 0; i < 100; i++) {
            _placeBet(market, bettors[i], BET_AMOUNT);
        }

        assertEq(market.totalBets(), 500e18);

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        // Each bettor: grossPayout = 5 * 1.5 = 7.5, profit = 2.5, fee = 0.125, net = 7.375
        uint256 expectedPerBettor = 7.375e18;
        for (uint256 i = 0; i < 100; i++) {
            uint256 claimable = market.getClaimableAmount(bettors[i]);
            assertApproxEqAbs(claimable, expectedPerBettor, 1e12);
        }

        // Creator gets remaining pool: 1500 - 750 = 750
        uint256 creatorClaim = market.getClaimableAmount(creator);
        assertApproxEqAbs(creatorClaim, 750e18, 1e12);
    }

    // ============ Creator Wins ============

    function test_CreatorWins_KeepsChallengerBets() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        for (uint256 i = 0; i < 100; i++) {
            _placeBet(market, bettors[i], BET_AMOUNT);
        }

        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        for (uint256 i = 0; i < 100; i++) {
            assertEq(market.getClaimableAmount(bettors[i]), 0);
        }

        uint256 expectedCreator = COLLATERAL + 500e18 - 25e18;
        assertApproxEqAbs(market.getClaimableAmount(creator), expectedCreator, 1e12);
    }

    // ============ No Bets ============

    function test_NoBets_CreatorWins() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);
        assertEq(market.getClaimableAmount(creator), COLLATERAL);
    }

    function test_NoBets_ChallengersWin() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);
        assertEq(market.getClaimableAmount(creator), COLLATERAL);
    }

    // ============ Capacity ============

    function test_CapacityLimit_2xOdds() public {
        ChallengerMarketV2 market = _createMarket(ODDS_200);

        _placeBet(market, bettors[0], 500e18);
        assertEq(market.remainingCapacity(), 0);

        vm.startPrank(bettors[1]);
        token.approve(address(market), 1e18);
        vm.expectRevert();
        market.placeBet(1e18);
        vm.stopPrank();
    }

    function test_FillToCapacity() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        uint256 accepted = 0;
        for (uint256 i = 0; i < 200; i++) {
            uint256 remaining = market.remainingCapacity();
            if (remaining < BET_AMOUNT) break;
            _placeBet(market, bettors[i], BET_AMOUNT);
            accepted++;
        }

        assertGe(accepted, 130);
        assertLe(accepted, 135);
    }

    // ============ Balance Invariant ============

    function test_BalanceInvariant_ChallengersWin() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        for (uint256 i = 0; i < 50; i++) {
            _placeBet(market, bettors[i], BET_AMOUNT);
        }

        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        uint256 totalIn = COLLATERAL + market.totalBets();
        uint256 totalOut = 0;

        for (uint256 i = 0; i < 50; i++) {
            uint256 c = market.getClaimableAmount(bettors[i]);
            if (c > 0) {
                vm.prank(bettors[i]);
                market.claim();
                totalOut += c;
            }
        }

        uint256 cc = market.getClaimableAmount(creator);
        vm.prank(creator);
        market.claim();
        totalOut += cc + market.accumulatedPlatformFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15, "Balance invariant violated");
    }

    function test_BalanceInvariant_CreatorWins() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        for (uint256 i = 0; i < 50; i++) {
            _placeBet(market, bettors[i], BET_AMOUNT);
        }

        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        uint256 totalIn = COLLATERAL + market.totalBets();

        uint256 cc = market.getClaimableAmount(creator);
        vm.prank(creator);
        market.claim();
        uint256 totalOut = cc + market.accumulatedPlatformFees() + market.accumulatedCreatorFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15, "Balance invariant violated");
    }

    // ============ Fuzz ============

    function testFuzz_BalanceInvariant(uint256 numBets, bool challengersWin) public {
        numBets = bound(numBets, 0, 50);

        ChallengerMarketV2 market = _createMarket(ODDS_150);

        uint256 actualBets = 0;
        for (uint256 i = 0; i < numBets; i++) {
            if (market.remainingCapacity() >= BET_AMOUNT) {
                _placeBet(market, bettors[i], BET_AMOUNT);
                actualBets++;
            }
        }

        IChallengerMarketV2.Outcome o = challengersWin
            ? IChallengerMarketV2.Outcome.ChallengersWin
            : IChallengerMarketV2.Outcome.CreatorWins;
        _resolve(market, o);

        uint256 totalIn = COLLATERAL + market.totalBets();
        uint256 totalOut = 0;

        for (uint256 i = 0; i < actualBets; i++) {
            uint256 c = market.getClaimableAmount(bettors[i]);
            if (c > 0) {
                vm.prank(bettors[i]);
                market.claim();
                totalOut += c;
            }
        }

        uint256 cc = market.getClaimableAmount(creator);
        if (cc > 0) {
            vm.prank(creator);
            market.claim();
            totalOut += cc;
        }

        totalOut += market.accumulatedPlatformFees() + market.accumulatedCreatorFees();

        assertApproxEqAbs(totalIn, totalOut, 1e15, "Balance invariant violated");
    }

    // ============ Cancel & Refund ============

    function test_CancelAndRefund() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);

        _placeBet(market, bettors[0], 100e18);
        _placeBet(market, bettors[1], 50e18);

        vm.prank(admin);
        factory.cancelMarket(address(market));

        vm.prank(creator);
        market.refund();
        assertEq(token.balanceOf(creator), 100000e18);

        uint256 bal0Before = token.balanceOf(bettors[0]);
        vm.prank(bettors[0]);
        market.refund();
        assertEq(token.balanceOf(bettors[0]), bal0Before + 100e18);

        vm.prank(bettors[1]);
        market.refund();
    }

    // ============ Access Control ============

    function test_RevertResolveByNonFactory() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        vm.expectRevert(IChallengerMarketV2.Unauthorized.selector);
        market.resolve(IChallengerMarketV2.Outcome.CreatorWins);
    }

    function test_RevertBetWhenResolved() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        _resolve(market, IChallengerMarketV2.Outcome.CreatorWins);

        vm.startPrank(bettors[0]);
        token.approve(address(market), BET_AMOUNT);
        vm.expectRevert(IChallengerMarketV2.MarketNotOpen.selector);
        market.placeBet(BET_AMOUNT);
        vm.stopPrank();
    }

    function test_RevertDoubleClaim() public {
        ChallengerMarketV2 market = _createMarket(ODDS_150);
        _placeBet(market, bettors[0], BET_AMOUNT);
        _resolve(market, IChallengerMarketV2.Outcome.ChallengersWin);

        vm.prank(bettors[0]);
        market.claim();

        vm.prank(bettors[0]);
        vm.expectRevert(IChallengerMarketV2.NothingToClaim.selector);
        market.claim();
    }
}
