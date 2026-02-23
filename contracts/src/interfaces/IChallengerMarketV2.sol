// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IChallengerMarketV2
/// @notice Interface for FusionX Challenger Mode markets (challenger-only, static odds)
interface IChallengerMarketV2 {
    // ============ Enums ============

    enum State {
        Open,             // 0 - Accepting bets
        Resolved,         // 1 - LEGACY: pre-upgrade resolved state, claims still work
        Cancelled,        // 2 - Market cancelled, refunds available
        PendingApproval,  // 3 - Outcome declared, awaiting admin sign-off
        Approved,         // 4 - Admin approved, claims open
        Disputed,         // 5 - Bettor raised a dispute
        Rejected          // 6 - Admin rejected, refunds available
    }

    enum Outcome {
        None,           // Not yet resolved
        CreatorWins,    // Creator's statement was true
        ChallengersWin  // Creator's statement was false
    }

    // ============ Events ============

    event BetPlaced(address indexed bettor, uint256 amount);
    event MarketResolved(Outcome indexed outcome);
    event PayoutApproved();
    event PayoutRejected(string reason);
    event MarketDisputed(address indexed disputer, string reason);
    event Claimed(address indexed user, uint256 amount);
    event MarketCancelled();
    event Refunded(address indexed user, uint256 amount);
    event FeesWithdrawn(address indexed recipient, uint256 amount);

    // ============ Errors ============

    error MarketNotOpen();
    error MarketNotResolved();
    error MarketNotCancelled();
    error MarketNotApproved();
    error InvalidState();
    error InvalidAmount();
    error ExceedsCapacity(uint256 maxBet);
    error NothingToClaim();
    error NothingToRefund();
    error Unauthorized();
    error InvalidOdds();
    error InvalidAddress();
    error DisputeWindowClosed();
    error NotABettor();
    error MarketNotStarted();
    error MarketEnded();
    error InvalidTime();

    // ============ View Functions ============

    function creator() external view returns (address);
    function token() external view returns (address);
    function statement() external view returns (string memory);
    function collateral() external view returns (uint256);
    function odds() external view returns (uint256);
    function state() external view returns (State);
    function outcome() external view returns (Outcome);
    function totalBets() external view returns (uint256);
    function remainingCapacity() external view returns (uint256);
    function totalPool() external view returns (uint256);
    function getBet(address user) external view returns (uint256);
    function getClaimableAmount(address user) external view returns (uint256);
    function resolvedAt() external view returns (uint256);
    function startTime() external view returns (uint256);
    function endTime() external view returns (uint256);

    // ============ State-Changing Functions ============

    function placeBet(uint256 amount) external;
    function resolve(Outcome _outcome) external;
    function approvePayout() external;
    function rejectPayout(string calldata reason) external;
    function dispute(string calldata reason) external;
    function claim() external;
    function cancel() external;
    function refund() external;
}
