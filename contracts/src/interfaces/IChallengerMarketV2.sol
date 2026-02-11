// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IChallengerMarketV2
/// @notice Interface for FusionX Challenger Mode markets (challenger-only, static odds)
interface IChallengerMarketV2 {
    // ============ Enums ============

    enum State {
        Open,       // Accepting bets
        Resolved,   // Outcome determined, claims open
        Cancelled   // Market cancelled, refunds available
    }

    enum Outcome {
        None,           // Not yet resolved
        CreatorWins,    // Creator's statement was true
        ChallengersWin  // Creator's statement was false
    }

    // ============ Events ============

    event BetPlaced(address indexed bettor, uint256 amount);
    event MarketResolved(Outcome indexed outcome);
    event Claimed(address indexed user, uint256 amount);
    event MarketCancelled();
    event Refunded(address indexed user, uint256 amount);
    event FeesWithdrawn(address indexed recipient, uint256 amount);

    // ============ Errors ============

    error MarketNotOpen();
    error MarketNotResolved();
    error MarketNotCancelled();
    error InvalidAmount();
    error ExceedsCapacity(uint256 maxBet);
    error NothingToClaim();
    error NothingToRefund();
    error Unauthorized();
    error InvalidOdds();
    error InvalidAddress();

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

    // ============ State-Changing Functions ============

    function placeBet(uint256 amount) external;
    function resolve(Outcome _outcome) external;
    function claim() external;
    function cancel() external;
    function refund() external;
}
