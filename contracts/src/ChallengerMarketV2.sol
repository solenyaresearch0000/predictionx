// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IChallengerMarketV2} from "./interfaces/IChallengerMarketV2.sol";

/// @dev Minimal interface for querying factory state from market contracts
interface IFactoryView {
    function owner() external view returns (address);
    function resolvers(address) external view returns (bool);
    function feeRecipient() external view returns (address);
}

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

    /// @notice Window after resolution during which bettors can dispute
    /// @dev Reserved for mainnet — dispute() will be re-added with onlyFactory gate
    uint256 public constant DISPUTE_WINDOW = 4 hours;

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

    /// @notice Tracks if user has claimed or refunded
    mapping(address => bool) public hasClaimed;

    /// @notice Accumulated platform fees
    uint256 public accumulatedPlatformFees;

    /// @notice Accumulated creator fees
    uint256 public accumulatedCreatorFees;

    /// @notice Timestamp when market was resolved (PendingApproval set)
    uint256 public override resolvedAt;

    /// @notice Timestamp when betting opens (0 = immediate)
    uint256 public override startTime;

    /// @notice Timestamp when betting closes (0 = no deadline)
    uint256 public override endTime;

    /// @notice Reserved for future upgrades (was 42, reduced by 3 for resolvedAt/startTime/endTime)
    uint256[39] private __gap;

    // ============ Modifiers ============

    modifier onlyOpen() {
        if (state != State.Open) revert MarketNotOpen();
        _;
    }

    /// @dev Accepts both Approved (new flow) and Resolved (legacy pre-upgrade markets)
    modifier onlyApproved() {
        if (state != State.Approved && state != State.Resolved) revert MarketNotApproved();
        _;
    }

    modifier onlyCancelledOrRejected() {
        if (state != State.Cancelled && state != State.Rejected) revert MarketNotCancelled();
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
    /// @param startTime_ Unix timestamp when betting opens (0 = immediately)
    /// @param endTime_   Unix timestamp when betting closes (0 = no deadline)
    function initialize(
        address creator_,
        address token_,
        string calldata statement_,
        uint256 collateral_,
        uint256 odds_,
        uint256 platformFeeRate_,
        uint256 creatorFeeRate_,
        address feeRecipient_,
        uint256 startTime_,
        uint256 endTime_
    ) external initializer {
        if (creator_ == address(0)) revert InvalidAddress();
        if (token_ == address(0)) revert InvalidAddress();
        if (feeRecipient_ == address(0)) revert InvalidAddress();
        if (collateral_ == 0) revert InvalidAmount();
        if (odds_ < MIN_ODDS || odds_ > MAX_ODDS) revert InvalidOdds();

        // Validate timestamps: startTime/endTime must be in the future if set;
        // if both set, startTime must be before endTime
        if (startTime_ > 0 && startTime_ <= block.timestamp) revert InvalidTime();
        if (endTime_ > 0 && endTime_ <= block.timestamp) revert InvalidTime();
        if (startTime_ > 0 && endTime_ > 0 && startTime_ >= endTime_) revert InvalidTime();

        creator = creator_;
        _token = IERC20(token_);
        factory = msg.sender;
        statement = statement_;
        collateral = collateral_;
        odds = odds_;
        platformFeeRate = platformFeeRate_;
        creatorFeeRate = creatorFeeRate_;
        feeRecipient = feeRecipient_;
        startTime = startTime_;
        endTime = endTime_;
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
    /// @dev Works for both Approved (new) and Resolved (legacy) states
    function getClaimableAmount(address user) public view override returns (uint256) {
        if ((state != State.Approved && state != State.Resolved) || hasClaimed[user]) return 0;

        if (outcome == Outcome.ChallengersWin) {
            uint256 userBet = _bets[user];
            if (userBet == 0) {
                // Creator gets remaining pool after challenger payouts
                if (user == creator) {
                    uint256 totalGross = (totalBets * odds) / WAD;
                    uint256 remaining = totalPool() - totalGross;
                    return remaining;
                }
                return 0;
            }
            uint256 grossPayout = (userBet * odds) / WAD;
            uint256 profit = grossPayout - userBet;
            uint256 fee = (profit * platformFeeRate) / WAD;
            return grossPayout - fee;
        } else if (outcome == Outcome.CreatorWins) {
            if (user == creator) {
                uint256 platformFee = (totalBets * platformFeeRate) / WAD;
                uint256 creatorFee_ = (totalBets * creatorFeeRate) / WAD;
                return collateral + totalBets - platformFee - creatorFee_;
            }
            return 0;
        }

        return 0;
    }

    // ============ External Functions ============

    /// @notice Place a challenger bet
    /// @dev Creator cannot bet on their own market to prevent dual-claim fund lockup
    function placeBet(uint256 amount) external override nonReentrant onlyOpen {
        if (msg.sender == creator) revert CreatorCannotBet();
        if (amount == 0) revert InvalidAmount();
        if (startTime > 0 && block.timestamp < startTime) revert MarketNotStarted();
        if (endTime > 0 && block.timestamp > endTime) revert MarketEnded();

        uint256 _odds = odds;
        uint256 _totalBets = totalBets;
        uint256 _collateral = collateral;

        uint256 potentialPayout = (amount * _odds) / WAD;
        uint256 currentLiability = (_totalBets * _odds) / WAD;
        if (currentLiability + potentialPayout > _collateral) {
            uint256 remainingLiability = _collateral - currentLiability;
            uint256 maxBet = (remainingLiability * WAD) / _odds;
            revert ExceedsCapacity(maxBet);
        }

        _bets[msg.sender] += amount;
        totalBets = _totalBets + amount;

        emit BetPlaced(msg.sender, amount);

        _token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Resolve the market — sets PendingApproval, starts dispute window and timelock
    function resolve(Outcome _outcome) external override onlyFactory onlyOpen {
        if (_outcome == Outcome.None) revert InvalidAmount();

        outcome = _outcome;
        state = State.PendingApproval;
        resolvedAt = block.timestamp;

        // Calculate fees at resolve time
        if (_outcome == Outcome.CreatorWins) {
            accumulatedPlatformFees = (totalBets * platformFeeRate) / WAD;
            accumulatedCreatorFees = (totalBets * creatorFeeRate) / WAD;
        } else {
            uint256 grossPayout = (totalBets * odds) / WAD;
            uint256 profit = grossPayout - totalBets;
            accumulatedPlatformFees = (profit * platformFeeRate) / WAD;
            accumulatedCreatorFees = 0;
        }

        emit MarketResolved(_outcome);
    }

    /// @notice Admin approves payout — transitions PendingApproval or Disputed → Approved
    /// @dev Called only by factory after timelock check
    function approvePayout() external override onlyFactory {
        if (state != State.PendingApproval && state != State.Disputed) revert InvalidState();
        state = State.Approved;
        emit PayoutApproved();
    }

    /// @notice Admin rejects payout — transitions PendingApproval or Disputed → Rejected
    /// @dev No timelock: admin must be able to protect users immediately
    function rejectPayout(string calldata reason) external override onlyFactory {
        if (state != State.PendingApproval && state != State.Disputed) revert InvalidState();
        state = State.Rejected;
        emit PayoutRejected(reason);
    }

    /// @notice Claim winnings after payout approval
    function claim() external override nonReentrant onlyApproved {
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

    /// @notice Refund after cancellation or rejection
    function refund() external override nonReentrant onlyCancelledOrRejected {
        if (hasClaimed[msg.sender]) revert NothingToRefund();

        uint256 refundAmount = 0;

        if (msg.sender == creator) {
            refundAmount = collateral;
        }

        refundAmount += _bets[msg.sender];

        if (refundAmount == 0) revert NothingToRefund();

        hasClaimed[msg.sender] = true;

        emit Refunded(msg.sender, refundAmount);

        _token.safeTransfer(msg.sender, refundAmount);
    }

    /// @notice Withdraw platform fees (only after Approved or legacy Resolved)
    /// @dev Allows feeRecipient directly, factory owner, or factory resolvers (fees routed to factory's current feeRecipient)
    function withdrawPlatformFees() external nonReentrant {
        if (state != State.Approved && state != State.Resolved) revert MarketNotApproved();

        address recipient;
        if (msg.sender == feeRecipient) {
            recipient = feeRecipient;
        } else {
            IFactoryView factoryView = IFactoryView(factory);

            // Check if caller is factory owner
            try factoryView.owner() returns (address factoryOwner) {
                if (factoryOwner != msg.sender) {
                    // Check if caller is a factory resolver
                    try factoryView.resolvers(msg.sender) returns (bool isResolver) {
                        if (!isResolver) revert Unauthorized();
                    } catch {
                        revert Unauthorized();
                    }
                }
            } catch {
                revert Unauthorized();
            }

            // Route fees to factory's current feeRecipient
            try factoryView.feeRecipient() returns (address factoryFeeRecipient) {
                recipient = factoryFeeRecipient;
            } catch {
                revert Unauthorized();
            }
        }

        uint256 fees = accumulatedPlatformFees;
        if (fees == 0) revert InvalidAmount();

        accumulatedPlatformFees = 0;

        emit FeesWithdrawn(recipient, fees);

        _token.safeTransfer(recipient, fees);
    }

    /// @notice Withdraw creator fees (only after Approved or legacy Resolved)
    function withdrawCreatorFees() external nonReentrant {
        if (msg.sender != creator) revert Unauthorized();
        if (state != State.Approved && state != State.Resolved) revert MarketNotApproved();

        uint256 fees = accumulatedCreatorFees;
        if (fees == 0) revert InvalidAmount();

        accumulatedCreatorFees = 0;

        emit FeesWithdrawn(creator, fees);

        _token.safeTransfer(creator, fees);
    }
}
