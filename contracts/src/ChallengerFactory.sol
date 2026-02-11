// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ChallengerMarket} from "./ChallengerMarket.sol";
import {IChallengerMarket} from "./interfaces/IChallengerMarket.sol";

/// @title ChallengerFactory
/// @author FusionX Team
/// @notice Factory contract for creating and managing Challenger Mode markets
/// @dev Handles market creation, resolution, and fee configuration
contract ChallengerFactory is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ Constants ============

    /// @notice Fixed-point scale
    uint256 public constant WAD = 1e18;

    /// @notice Default platform fee rate (5% = 0.05e18)
    uint256 public constant DEFAULT_FEE_RATE = 0.05e18;

    // ============ State Variables ============

    /// @notice Platform fee rate
    uint256 public platformFeeRate;

    /// @notice Address receiving platform fees
    address public feeRecipient;

    /// @notice Authorized resolvers (oracles/admins)
    mapping(address => bool) public resolvers;

    /// @notice All created markets
    address[] public markets;

    /// @notice Markets created by each user
    mapping(address => address[]) public userMarkets;

    /// @notice Whitelisted tokens for betting
    mapping(address => bool) public allowedTokens;

    /// @notice Tracks markets created by this factory
    mapping(address => bool) public isMarket;

    // ============ Events ============

    event MarketCreated(
        address indexed market,
        address indexed creator,
        address token,
        string statement,
        uint256 collateral,
        uint256 odds
    );
    event MarketResolved(address indexed market, IChallengerMarket.Outcome outcome);
    event MarketCancelled(address indexed market);
    event ResolverUpdated(address indexed resolver, bool status);
    event FeeRecipientUpdated(address indexed newRecipient);
    event FeeRateUpdated(uint256 newRate);
    event TokenWhitelisted(address indexed token, bool status);

    // ============ Errors ============

    error InvalidAddress();
    error InvalidFeeRate();
    error TokenNotAllowed();
    error NotResolver();
    error MarketNotFound();

    // ============ Constructor ============

    constructor(address _feeRecipient) Ownable(msg.sender) {
        if (_feeRecipient == address(0)) revert InvalidAddress();
        feeRecipient = _feeRecipient;
        platformFeeRate = DEFAULT_FEE_RATE;
        resolvers[msg.sender] = true;
    }

    // ============ Modifiers ============

    modifier onlyResolver() {
        if (!resolvers[msg.sender]) revert NotResolver();
        _;
    }

    // ============ External Functions ============

    /// @notice Create a new Challenger Mode market
    /// @param token Payment token address
    /// @param statement Market statement
    /// @param collateral Creator's collateral amount
    /// @param odds Odds multiplier (1.5e18 = 1.5x)
    /// @return market Address of created market
    function createMarket(
        address token,
        string calldata statement,
        uint256 collateral,
        uint256 odds
    ) external nonReentrant returns (address market) {
        // CHECKS
        if (!allowedTokens[token]) revert TokenNotAllowed();

        // Create market
        market = address(
            new ChallengerMarket(
                msg.sender,
                token,
                statement,
                collateral,
                odds,
                platformFeeRate,
                feeRecipient
            )
        );

        // EFFECTS
        markets.push(market);
        userMarkets[msg.sender].push(market);
        isMarket[market] = true;

        emit MarketCreated(market, msg.sender, token, statement, collateral, odds);

        // INTERACTIONS - Transfer collateral to market
        IERC20(token).safeTransferFrom(msg.sender, market, collateral);

        return market;
    }

    /// @notice Resolve a market with an outcome
    /// @param market Market address
    /// @param outcome Market outcome
    function resolveMarket(
        address market,
        IChallengerMarket.Outcome outcome
    ) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();
        IChallengerMarket(market).resolve(outcome);
        emit MarketResolved(market, outcome);
    }

    /// @notice Cancel a market
    /// @param market Market address
    function cancelMarket(address market) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();
        IChallengerMarket(market).cancel();
        emit MarketCancelled(market);
    }

    // ============ Admin Functions ============

    /// @notice Set resolver status
    /// @param resolver Address to update
    /// @param status New resolver status
    function setResolver(address resolver, bool status) external onlyOwner {
        if (resolver == address(0)) revert InvalidAddress();
        resolvers[resolver] = status;
        emit ResolverUpdated(resolver, status);
    }

    /// @notice Set fee recipient
    /// @param newRecipient New fee recipient address
    function setFeeRecipient(address newRecipient) external onlyOwner {
        if (newRecipient == address(0)) revert InvalidAddress();
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }

    /// @notice Set platform fee rate
    /// @param newRate New fee rate (max 10% = 0.1e18)
    function setFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > 0.1e18) revert InvalidFeeRate();
        platformFeeRate = newRate;
        emit FeeRateUpdated(newRate);
    }

    /// @notice Whitelist or remove a token
    /// @param token Token address
    /// @param status Whitelist status
    function setAllowedToken(address token, bool status) external onlyOwner {
        if (token == address(0)) revert InvalidAddress();
        allowedTokens[token] = status;
        emit TokenWhitelisted(token, status);
    }

    // ============ View Functions ============

    /// @notice Get total number of markets
    function getMarketsCount() external view returns (uint256) {
        return markets.length;
    }

    /// @notice Get all markets
    function getMarkets() external view returns (address[] memory) {
        return markets;
    }

    /// @notice Get markets by user
    function getUserMarkets(address user) external view returns (address[] memory) {
        return userMarkets[user];
    }

    /// @notice Get paginated markets
    /// @param offset Starting index
    /// @param limit Max markets to return
    function getMarketsPaginated(
        uint256 offset,
        uint256 limit
    ) external view returns (address[] memory result) {
        uint256 total = markets.length;
        if (offset >= total) return new address[](0);

        uint256 end = offset + limit;
        if (end > total) end = total;

        result = new address[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            result[i - offset] = markets[i];
        }
    }
}
