// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IChallengerMarket} from "./interfaces/IChallengerMarket.sol";

/// @title ChallengerMarket
/// @author FusionX Team
/// @notice Individual Challenger Mode market where creator stakes collateral and bettors challenge
/// @dev Implements fixed-odds betting with proportional YES bettor payouts
///      Source: Validated Monte Carlo simulation (challenger_mode_simulation.py)
///
/// Settlement Logic:
/// - If NO wins: NO bettors get stake × odds, creator gets remaining pool
/// - If YES wins: Creator and YES bettors split NO stakes proportionally
/// - Platform fee: 5% on winnings (profit for NO wins, NO stakes for YES wins)
///
/// Invariant: total_in == total_out (validated in tests)
contract ChallengerMarket is IChallengerMarket, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ Constants ============

    /// @notice Fixed-point scale (1e18)
    uint256 public constant WAD = 1e18;

    /// @notice Minimum odds (1.01x = 1.01e18)
    uint256 public constant MIN_ODDS = 1.01e18;

    /// @notice Maximum odds (10x = 10e18)
    uint256 public constant MAX_ODDS = 10e18;

    // ============ Immutables ============

    /// @notice Market creator who stakes collateral
    address public immutable override creator;

    /// @notice Token used for betting (e.g., USDT)
    IERC20 public immutable token;

    /// @notice Factory that created this market
    address public immutable factory;

    /// @notice Creator's collateral amount
    uint256 public immutable override collateral;

    /// @notice Odds multiplier for NO bettors (fixed-point 18 decimals)
    /// @dev 1.5x = 1.5e18
    uint256 public immutable override odds;

    /// @notice Platform fee rate (fixed-point 18 decimals)
    /// @dev 5% = 0.05e18
    uint256 public immutable platformFeeRate;

    /// @notice Address receiving platform fees
    address public immutable feeRecipient;

    // ============ State Variables ============

    /// @notice Market statement (e.g., "Blue Jays will win")
    string public override statement;

    /// @notice Current market state
    State public override state;

    /// @notice Market outcome (set after resolution)
    Outcome public override outcome;

    /// @notice Total amount bet on NO
    uint256 public override totalNoBets;

    /// @notice Total amount bet on YES
    uint256 public override totalYesBets;

    /// @notice Individual NO bets by address
    mapping(address => uint256) public override noBets;

    /// @notice Individual YES bets by address
    mapping(address => uint256) public override yesBets;

    /// @notice Tracks if user has claimed
    mapping(address => bool) public hasClaimed;

    /// @notice Accumulated platform fees to withdraw
    uint256 public accumulatedFees;

    // ============ Constructor ============

    /// @param _creator Market creator address
    /// @param _token Payment token address
    /// @param _statement Market statement
    /// @param _collateral Creator's collateral amount
    /// @param _odds Odds multiplier (1.5e18 = 1.5x)
    /// @param _platformFeeRate Platform fee rate (0.05e18 = 5%)
    /// @param _feeRecipient Address to receive fees
    constructor(
        address _creator,
        address _token,
        string memory _statement,
        uint256 _collateral,
        uint256 _odds,
        uint256 _platformFeeRate,
        address _feeRecipient
    ) {
        // Validate inputs
        if (_creator == address(0)) revert Unauthorized();
        if (_token == address(0)) revert InvalidAmount();
        if (_feeRecipient == address(0)) revert Unauthorized();
        if (_odds < MIN_ODDS || _odds > MAX_ODDS) revert InvalidOdds();
        if (_collateral == 0) revert InvalidAmount();

        creator = _creator;
        token = IERC20(_token);
        factory = msg.sender;
        statement = _statement;
        collateral = _collateral;
        odds = _odds;
        platformFeeRate = _platformFeeRate;
        feeRecipient = _feeRecipient;
        state = State.Open;
    }

    // ============ Modifiers ============

    modifier onlyOpen() {
        if (state != State.Open) revert MarketNotOpen();
        _;
    }

    modifier onlyResolved() {
        if (state != State.Resolved) revert MarketNotResolved();
        _;
    }

    modifier onlyCancelled() {
        if (state != State.Cancelled) revert MarketNotCancelled();
        _;
    }

    modifier onlyFactory() {
        if (msg.sender != factory) revert Unauthorized();
        _;
    }

    // ============ View Functions ============

    /// @notice Calculate remaining capacity for NO bets
    /// @return Maximum additional NO bet amount
    function remainingNoCapacity() public view override returns (uint256) {
        // Source: challenger_mode_simulation.py lines 88-95
        // max_no_payout must not exceed collateral
        // current_liability = totalNoBets * odds / WAD
        // remaining_liability = collateral - current_liability
        // remaining_bet_capacity = remaining_liability * WAD / odds

        uint256 currentLiability = (totalNoBets * odds) / WAD;
        if (currentLiability >= collateral) return 0;

        uint256 remainingLiability = collateral - currentLiability;
        return (remainingLiability * WAD) / odds;
    }

    /// @notice Calculate maximum payout to NO bettors
    /// @return Total payout if NO wins
    function maxNoPayout() public view returns (uint256) {
        return (totalNoBets * odds) / WAD;
    }

    /// @notice Get total pool (collateral + all bets)
    /// @return Total funds in market
    function totalPool() public view returns (uint256) {
        return collateral + totalNoBets + totalYesBets;
    }

    /// @notice Calculate claimable amount for a user
    /// @param user Address to check
    /// @return Amount user can claim
    function getClaimableAmount(address user) public view override returns (uint256) {
        if (state != State.Resolved || hasClaimed[user]) return 0;

        if (outcome == Outcome.No) {
            // NO wins
            if (user == creator) {
                // Creator gets remaining pool after NO payouts
                // Source: challenger_mode_simulation.py line 170
                // creator_return = total_pool - gross_no_payout
                uint256 grossNoPayout = maxNoPayout();
                return totalPool() - grossNoPayout;
            } else {
                // NO bettors get stake × odds (minus fee)
                uint256 userNoBet = noBets[user];
                if (userNoBet == 0) return 0;

                uint256 grossPayout = (userNoBet * odds) / WAD;
                uint256 profit = grossPayout - userNoBet;
                uint256 fee = (profit * platformFeeRate) / WAD;
                return grossPayout - fee;
            }
        } else if (outcome == Outcome.Yes) {
            // YES wins
            if (user == creator) {
                // Creator gets collateral + share of NO stakes
                return _calculateCreatorPayout();
            } else {
                // YES bettors get stake + proportional share
                uint256 userYesBet = yesBets[user];
                if (userYesBet == 0) return 0;
                return _calculateYesBettorPayout(userYesBet);
            }
        }

        return 0;
    }

    // ============ External Functions ============

    /// @notice Place a bet on YES or NO
    /// @param side Betting side (Yes or No)
    /// @param amount Bet amount
    function placeBet(Side side, uint256 amount) external override nonReentrant onlyOpen {
        // CHECKS
        if (amount == 0) revert InvalidAmount();

        if (side == Side.No) {
            // Check capacity for NO bets
            uint256 potentialPayout = (amount * odds) / WAD;
            uint256 currentLiability = maxNoPayout();
            if (currentLiability + potentialPayout > collateral) {
                revert ExceedsCapacity(remainingNoCapacity());
            }
        }

        // EFFECTS
        if (side == Side.No) {
            noBets[msg.sender] += amount;
            totalNoBets += amount;
        } else {
            yesBets[msg.sender] += amount;
            totalYesBets += amount;
        }

        emit BetPlaced(msg.sender, side, amount);

        // INTERACTIONS
        token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Resolve the market with an outcome
    /// @param _outcome The outcome (Yes or No)
    function resolve(Outcome _outcome) external override onlyFactory onlyOpen {
        if (_outcome == Outcome.None) revert InvalidAmount();

        // EFFECTS
        outcome = _outcome;
        state = State.Resolved;

        // Calculate and store platform fees
        accumulatedFees = _calculatePlatformFee();

        emit MarketResolved(_outcome);
    }

    /// @notice Claim winnings after resolution
    function claim() external override nonReentrant onlyResolved {
        // CHECKS
        if (hasClaimed[msg.sender]) revert NothingToClaim();

        uint256 payout = getClaimableAmount(msg.sender);
        if (payout == 0) revert NothingToClaim();

        // EFFECTS
        hasClaimed[msg.sender] = true;

        emit Claimed(msg.sender, payout);

        // INTERACTIONS
        token.safeTransfer(msg.sender, payout);
    }

    /// @notice Cancel the market (only factory/admin)
    function cancel() external override onlyFactory onlyOpen {
        state = State.Cancelled;
        emit MarketCancelled();
    }

    /// @notice Refund bet after cancellation
    function refund() external override nonReentrant onlyCancelled {
        // CHECKS
        uint256 refundAmount = 0;

        if (msg.sender == creator) {
            // Creator gets collateral back
            if (!hasClaimed[msg.sender]) {
                refundAmount = collateral;
            }
        }

        // Add user's bets
        if (!hasClaimed[msg.sender]) {
            refundAmount += noBets[msg.sender] + yesBets[msg.sender];
        }

        if (refundAmount == 0) revert NothingToRefund();

        // EFFECTS
        hasClaimed[msg.sender] = true;

        emit Refunded(msg.sender, refundAmount);

        // INTERACTIONS
        token.safeTransfer(msg.sender, refundAmount);
    }

    /// @notice Withdraw accumulated platform fees
    function withdrawFees() external nonReentrant {
        if (msg.sender != feeRecipient) revert Unauthorized();
        if (state != State.Resolved) revert MarketNotResolved();

        uint256 fees = accumulatedFees;
        if (fees == 0) revert InvalidAmount();

        accumulatedFees = 0;
        emit Claimed(feeRecipient, fees); // Reuse Claimed event for fee withdrawal
        token.safeTransfer(feeRecipient, fees);
    }

    // ============ Internal Functions ============

    /// @dev Calculate platform fee based on outcome
    /// Source: challenger_mode_simulation.py lines 151-216
    function _calculatePlatformFee() internal view returns (uint256) {
        if (outcome == Outcome.No) {
            // Fee on NO bettors' profit
            uint256 grossPayout = maxNoPayout();
            uint256 profit = grossPayout - totalNoBets;
            return (profit * platformFeeRate) / WAD;
        } else {
            // Fee on NO stakes being distributed
            return (totalNoBets * platformFeeRate) / WAD;
        }
    }

    /// @dev Calculate creator's payout when YES wins
    function _calculateCreatorPayout() internal view returns (uint256) {
        // Source: challenger_mode_simulation.py lines 184-206
        // prize_pool = total_no_bets
        // platform_fee = prize_pool × fee_rate
        // distributable = prize_pool - platform_fee
        // creator_share = (collateral / total_yes_side) × distributable

        uint256 prizePool = totalNoBets;
        uint256 fee = (prizePool * platformFeeRate) / WAD;
        uint256 distributable = prizePool - fee;

        uint256 totalYesSide = collateral + totalYesBets;
        uint256 creatorShare = (totalYesSide > 0)
            ? (collateral * distributable) / totalYesSide
            : distributable;

        return collateral + creatorShare;
    }

    /// @dev Calculate YES bettor's payout when YES wins
    function _calculateYesBettorPayout(uint256 userBet) internal view returns (uint256) {
        uint256 prizePool = totalNoBets;
        uint256 fee = (prizePool * platformFeeRate) / WAD;
        uint256 distributable = prizePool - fee;

        uint256 totalYesSide = collateral + totalYesBets;
        uint256 userShare = (totalYesSide > 0)
            ? (userBet * distributable) / totalYesSide
            : 0;

        return userBet + userShare;
    }
}
