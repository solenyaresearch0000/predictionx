// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IChallengerMarketV2} from "./interfaces/IChallengerMarketV2.sol";

/// @title ChallengerMarketV2
/// @author FusionX Team
/// @notice Challenger-only market with static odds. No YES voting.
/// @dev Bettors can only challenge (bet against) the creator at fixed odds.
///      Creator stakes collateral. Challengers bet against the creator's statement.
///      If creator wins: keeps collateral + challenger bets (minus fees).
///      If challengers win: paid out at static odds from collateral pool.
///      Uses Beacon Proxy pattern for upgrades.
contract ChallengerMarketV2 is IChallengerMarketV2, Initializable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ Constants ============

    uint256 public constant WAD = 1e18;
    uint256 public constant MIN_ODDS = 1.01e18;
    uint256 public constant MAX_ODDS = 100e18;

    // ============ Storage ============

    /// @notice Market creator who stakes collateral
    address public override creator;

    /// @notice Token used for betting
    IERC20 private _token;

    /// @notice Factory that created this market
    address public factory;

    /// @notice Market statement/question
    string public override statement;

    /// @notice Creator's collateral amount
    uint256 public override collateral;

    /// @notice Static odds for challengers (e.g. 1.5e18 = 1.5x)
    uint256 public override odds;

    /// @notice Current market state
    State public override state;

    /// @notice Market outcome (set after resolution)
    Outcome public override outcome;

    /// @notice Platform fee rate
    uint256 public platformFeeRate;

    /// @notice Creator fee rate
    uint256 public creatorFeeRate;

    /// @notice Platform fee recipient
    address public feeRecipient;

    /// @notice Total challenger bets
    uint256 public override totalBets;

    /// @notice User bets: user => amount
    mapping(address => uint256) private _bets;

    /// @notice Tracks if user has claimed
    mapping(address => bool) public hasClaimed;

    /// @notice Accumulated platform fees
    uint256 public accumulatedPlatformFees;

    /// @notice Accumulated creator fees
    uint256 public accumulatedCreatorFees;

    /// @notice Reserved for future upgrades
    uint256[42] private __gap;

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

    // ============ Initializer ============

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initialize the market
    /// @param creator_ Market creator
    /// @param token_ Payment token
    /// @param statement_ Market statement
    /// @param collateral_ Creator's collateral
    /// @param odds_ Static odds for challengers
    /// @param platformFeeRate_ Platform fee rate
    /// @param creatorFeeRate_ Creator fee rate
    /// @param feeRecipient_ Fee recipient address
    function initialize(
        address creator_,
        address token_,
        string calldata statement_,
        uint256 collateral_,
        uint256 odds_,
        uint256 platformFeeRate_,
        uint256 creatorFeeRate_,
        address feeRecipient_
    ) external initializer {
        if (creator_ == address(0)) revert InvalidAddress();
        if (token_ == address(0)) revert InvalidAddress();
        if (feeRecipient_ == address(0)) revert InvalidAddress();
        if (collateral_ == 0) revert InvalidAmount();
        if (odds_ < MIN_ODDS || odds_ > MAX_ODDS) revert InvalidOdds();

        creator = creator_;
        _token = IERC20(token_);
        factory = msg.sender;
        statement = statement_;
        collateral = collateral_;
        odds = odds_;
        platformFeeRate = platformFeeRate_;
        creatorFeeRate = creatorFeeRate_;
        feeRecipient = feeRecipient_;
        state = State.Open;
        outcome = Outcome.None;
    }

    // ============ View Functions ============

    /// @notice Get token address
    function token() external view override returns (address) {
        return address(_token);
    }

    /// @notice Calculate remaining capacity for challenger bets
    function remainingCapacity() public view override returns (uint256) {
        uint256 currentLiability = (totalBets * odds) / WAD;
        if (currentLiability >= collateral) return 0;
        uint256 remainingLiability = collateral - currentLiability;
        return (remainingLiability * WAD) / odds;
    }

    /// @notice Get total pool (collateral + all bets)
    function totalPool() public view override returns (uint256) {
        return collateral + totalBets;
    }

    /// @notice Get a user's bet amount
    function getBet(address user) external view override returns (uint256) {
        return _bets[user];
    }

    /// @notice Calculate claimable amount for a user
    function getClaimableAmount(address user) public view override returns (uint256) {
        if (state != State.Resolved || hasClaimed[user]) return 0;

        if (outcome == Outcome.ChallengersWin) {
            // Challengers win — fixed odds payout
            uint256 userBet = _bets[user];
            if (userBet == 0) {
                // Creator gets remaining pool after challenger payouts
                if (user == creator) {
                    uint256 grossPayout = (totalBets * odds) / WAD;
                    uint256 remaining = totalPool() - grossPayout;
                    return remaining;
                }
                return 0;
            }
            uint256 grossPayout = (userBet * odds) / WAD;
            uint256 profit = grossPayout - userBet;
            uint256 fee = (profit * platformFeeRate) / WAD;
            return grossPayout - fee;
        } else if (outcome == Outcome.CreatorWins) {
            // Creator wins — keeps collateral + challenger bets minus fees
            if (user == creator) {
                uint256 platformFee = (totalBets * platformFeeRate) / WAD;
                uint256 creatorFee_ = (totalBets * creatorFeeRate) / WAD;
                return collateral + totalBets - platformFee - creatorFee_;
            }
            // Challengers lose everything
            return 0;
        }

        return 0;
    }

    // ============ External Functions ============

    /// @notice Place a challenger bet
    function placeBet(uint256 amount) external override nonReentrant onlyOpen {
        if (amount == 0) revert InvalidAmount();

        // Check capacity
        uint256 potentialPayout = (amount * odds) / WAD;
        uint256 currentLiability = (totalBets * odds) / WAD;
        if (currentLiability + potentialPayout > collateral) {
            revert ExceedsCapacity(remainingCapacity());
        }

        // Update state (Checks-Effects-Interactions)
        _bets[msg.sender] += amount;
        totalBets += amount;

        emit BetPlaced(msg.sender, amount);

        // Transfer tokens
        _token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Resolve the market
    function resolve(Outcome _outcome) external override onlyFactory onlyOpen {
        if (_outcome == Outcome.None) revert InvalidAmount();

        outcome = _outcome;
        state = State.Resolved;

        // Calculate fees
        if (_outcome == Outcome.CreatorWins) {
            accumulatedPlatformFees = (totalBets * platformFeeRate) / WAD;
            accumulatedCreatorFees = (totalBets * creatorFeeRate) / WAD;
        } else {
            // Challengers win — fee on profit
            uint256 grossPayout = (totalBets * odds) / WAD;
            uint256 profit = grossPayout - totalBets;
            accumulatedPlatformFees = (profit * platformFeeRate) / WAD;
            accumulatedCreatorFees = 0;
        }

        emit MarketResolved(_outcome);
    }

    /// @notice Claim winnings
    function claim() external override nonReentrant onlyResolved {
        if (hasClaimed[msg.sender]) revert NothingToClaim();

        uint256 payout = getClaimableAmount(msg.sender);
        if (payout == 0) revert NothingToClaim();

        hasClaimed[msg.sender] = true;

        emit Claimed(msg.sender, payout);

        _token.safeTransfer(msg.sender, payout);
    }

    /// @notice Cancel the market
    function cancel() external override onlyFactory onlyOpen {
        state = State.Cancelled;
        emit MarketCancelled();
    }

    /// @notice Refund after cancellation
    function refund() external override nonReentrant onlyCancelled {
        if (hasClaimed[msg.sender]) revert NothingToRefund();

        uint256 refundAmount = 0;

        // Creator gets collateral back
        if (msg.sender == creator) {
            refundAmount = collateral;
        }

        // Add user's bet
        refundAmount += _bets[msg.sender];

        if (refundAmount == 0) revert NothingToRefund();

        hasClaimed[msg.sender] = true;

        emit Refunded(msg.sender, refundAmount);

        _token.safeTransfer(msg.sender, refundAmount);
    }

    /// @notice Withdraw platform fees
    function withdrawPlatformFees() external nonReentrant {
        if (msg.sender != feeRecipient) revert Unauthorized();
        if (state != State.Resolved) revert MarketNotResolved();

        uint256 fees = accumulatedPlatformFees;
        if (fees == 0) revert InvalidAmount();

        accumulatedPlatformFees = 0;

        emit FeesWithdrawn(feeRecipient, fees);

        _token.safeTransfer(feeRecipient, fees);
    }

    /// @notice Withdraw creator fees
    function withdrawCreatorFees() external nonReentrant {
        if (msg.sender != creator) revert Unauthorized();
        if (state != State.Resolved) revert MarketNotResolved();

        uint256 fees = accumulatedCreatorFees;
        if (fees == 0) revert InvalidAmount();

        accumulatedCreatorFees = 0;

        emit FeesWithdrawn(creator, fees);

        _token.safeTransfer(creator, fees);
    }
}
