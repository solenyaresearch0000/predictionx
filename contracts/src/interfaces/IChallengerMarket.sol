// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IChallengerMarket
/// @notice Interface for FusionX Challenger Mode markets
interface IChallengerMarket {
    // ============ Enums ============

    enum State {
        Open,       // Accepting bets
        Resolved,   // Outcome determined, claims open
        Settled,    // All claims processed
        Cancelled   // Market cancelled, refunds available
    }

    enum Outcome {
        None,   // Not yet resolved
        Yes,    // Creator wins
        No      // Challengers win
    }

    enum Side {
        Yes,    // Betting with creator
        No      // Betting against creator (challenger)
    }

    // ============ Events ============

    event BetPlaced(address indexed bettor, Side side, uint256 amount);
    event MarketResolved(Outcome outcome);
    event Claimed(address indexed user, uint256 amount);
    event MarketCancelled();
    event Refunded(address indexed user, uint256 amount);

    // ============ Errors ============

    error MarketNotOpen();
    error MarketNotResolved();
    error MarketNotCancelled();
    error InvalidAmount();
    error ExceedsCapacity(uint256 maxBet);
    error NothingToClaim();
    error NothingToRefund();
    error TransferFailed();
    error Unauthorized();
    error InvalidOdds();
    error AlreadyResolved();

    // ============ View Functions ============

    function creator() external view returns (address);
    function statement() external view returns (string memory);
    function collateral() external view returns (uint256);
    function odds() external view returns (uint256);
    function state() external view returns (State);
    function outcome() external view returns (Outcome);
    function totalNoBets() external view returns (uint256);
    function totalYesBets() external view returns (uint256);
    function noBets(address user) external view returns (uint256);
    function yesBets(address user) external view returns (uint256);
    function remainingNoCapacity() external view returns (uint256);
    function getClaimableAmount(address user) external view returns (uint256);

    // ============ State-Changing Functions ============

    function placeBet(Side side, uint256 amount) external;
    function resolve(Outcome _outcome) external;
    function claim() external;
    function cancel() external;
    function refund() external;
}
