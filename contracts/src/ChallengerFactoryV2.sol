// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {BeaconProxy} from "@openzeppelin/contracts/proxy/beacon/BeaconProxy.sol";
import {UpgradeableBeacon} from "@openzeppelin/contracts/proxy/beacon/UpgradeableBeacon.sol";
import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ChallengerMarketV2} from "./ChallengerMarketV2.sol";
import {IChallengerMarketV2} from "./interfaces/IChallengerMarketV2.sol";

/// @title ChallengerFactoryV2
/// @author FusionX Team
/// @notice Factory for creating challenger-only markets with static odds
/// @dev Uses UUPS pattern for factory upgrades, Beacon pattern for market upgrades
contract ChallengerFactoryV2 is Initializable, OwnableUpgradeable, UUPSUpgradeable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ Constants ============

    uint256 public constant WAD = 1e18;
    uint256 public constant DEFAULT_PLATFORM_FEE = 0.05e18;
    uint256 public constant MAX_PLATFORM_FEE = 0.1e18;
    uint256 public constant MAX_CREATOR_FEE = 0.05e18;

    /// @notice Minimum time after resolution before admin can approve payout
    /// @dev Disabled for this version; set to 24 hours for mainnet if needed
    uint256 public constant PAYOUT_TIMELOCK = 0;

    /// @notice Minimum collateral for market creation (1 USDT at 18 decimals)
    uint256 public constant MIN_COLLATERAL = 1e18;

    // ============ State Variables ============

    /// @notice Beacon for market proxies
    UpgradeableBeacon public marketBeacon;

    /// @notice Platform fee rate
    uint256 public platformFeeRate;

    /// @notice Default creator fee rate
    uint256 public defaultCreatorFeeRate;

    /// @notice Address receiving platform fees
    address public feeRecipient;

    /// @notice Authorized resolvers/admins — can resolve, cancel, approve, and reject markets
    mapping(address => bool) public resolvers;

    /// @notice All created markets
    address[] public markets;

    /// @notice Markets created by each user
    mapping(address => address[]) public userMarkets;

    /// @notice Whitelisted tokens for betting
    mapping(address => bool) public allowedTokens;

    /// @notice Tracks markets created by this factory
    mapping(address => bool) public isMarket;

    /// @notice Reserved for future upgrades
    uint256[44] private __gap;

    // ============ Events ============

    event MarketCreated(
        address indexed market,
        address indexed creator,
        address token,
        string statement,
        uint256 collateral,
        uint256 odds,
        uint256 startTime,
        uint256 endTime
    );
    event MarketResolved(address indexed market, IChallengerMarketV2.Outcome outcome);
    event MarketCancelled(address indexed market);
    event PayoutApproved(address indexed market, address indexed admin);
    event PayoutRejected(address indexed market, address indexed admin, string reason);
    event ResolverUpdated(address indexed resolver, bool status);
    event FeeRecipientUpdated(address indexed newRecipient);
    event PlatformFeeRateUpdated(uint256 newRate);
    event DefaultCreatorFeeRateUpdated(uint256 newRate);
    event TokenWhitelisted(address indexed token, bool status);
    event BeaconUpgraded(address indexed newImplementation);

    // ============ Errors ============

    error InvalidAddress();
    error InvalidAmount();
    error InvalidFeeRate();
    error TokenNotAllowed();
    error NotResolver();
    error MarketNotFound();
    error TimelockActive(uint256 unlocksAt);
    error InvalidTime();

    // ============ Initializer ============

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initialize the factory
    function initialize(
        address _feeRecipient,
        address _marketImplementation
    ) external initializer {
        if (_feeRecipient == address(0)) revert InvalidAddress();
        if (_marketImplementation == address(0)) revert InvalidAddress();

        __Ownable_init(msg.sender);

        feeRecipient = _feeRecipient;
        platformFeeRate = DEFAULT_PLATFORM_FEE;
        defaultCreatorFeeRate = 0;
        resolvers[msg.sender] = true;

        marketBeacon = new UpgradeableBeacon(_marketImplementation, address(this));
    }

    // ============ Modifiers ============

    modifier onlyResolver() {
        if (!resolvers[msg.sender]) revert NotResolver();
        _;
    }

    // ============ External Functions ============

    /// @notice Create a new challenger-only market
    /// @param startTime Unix timestamp when betting opens (0 = immediately)
    /// @param endTime   Unix timestamp when betting closes (0 = no deadline)
    function createMarket(
        address token,
        string calldata statement,
        uint256 collateral,
        uint256 odds,
        uint256 startTime,
        uint256 endTime
    ) external nonReentrant returns (address market) {
        return _createMarket(token, statement, collateral, odds, defaultCreatorFeeRate, startTime, endTime);
    }

    /// @notice Create a market with custom creator fee rate
    /// @param startTime Unix timestamp when betting opens (0 = immediately)
    /// @param endTime   Unix timestamp when betting closes (0 = no deadline)
    function createMarketWithCustomFee(
        address token,
        string calldata statement,
        uint256 collateral,
        uint256 odds,
        uint256 creatorFeeRate,
        uint256 startTime,
        uint256 endTime
    ) external nonReentrant returns (address market) {
        if (creatorFeeRate > MAX_CREATOR_FEE) revert InvalidFeeRate();
        return _createMarket(token, statement, collateral, odds, creatorFeeRate, startTime, endTime);
    }

    /// @notice Resolve a market — sets PendingApproval state and starts dispute window
    function resolveMarket(
        address market,
        IChallengerMarketV2.Outcome _outcome
    ) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();
        ChallengerMarketV2(market).resolve(_outcome);
        emit MarketResolved(market, _outcome);
    }

    /// @notice Cancel a market
    function cancelMarket(address market) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();
        ChallengerMarketV2(market).cancel();
        emit MarketCancelled(market);
    }

    /// @notice Approve payout for a market after the 24-hour timelock has elapsed
    /// @dev Timelock starts when creator calls resolveMarket. No approval before 24h.
    function approvePayout(address market) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();

        uint256 resolvedAt = IChallengerMarketV2(market).resolvedAt();
        uint256 unlocksAt = resolvedAt + PAYOUT_TIMELOCK;
        if (block.timestamp < unlocksAt) revert TimelockActive(unlocksAt);

        ChallengerMarketV2(market).approvePayout();
        emit PayoutApproved(market, msg.sender);
    }

    /// @notice Reject a market payout immediately — no timelock
    /// @dev Admin can reject at any time to protect users from bad resolutions
    function rejectPayout(address market, string calldata reason) external onlyResolver {
        if (!isMarket[market]) revert MarketNotFound();
        ChallengerMarketV2(market).rejectPayout(reason);
        emit PayoutRejected(market, msg.sender, reason);
    }

    // ============ Admin Functions ============

    /// @notice Add or remove a resolver/admin address
    function setResolver(address resolver, bool status) external onlyOwner {
        if (resolver == address(0)) revert InvalidAddress();
        resolvers[resolver] = status;
        emit ResolverUpdated(resolver, status);
    }

    function setFeeRecipient(address newRecipient) external onlyOwner {
        if (newRecipient == address(0)) revert InvalidAddress();
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }

    function setPlatformFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > MAX_PLATFORM_FEE) revert InvalidFeeRate();
        platformFeeRate = newRate;
        emit PlatformFeeRateUpdated(newRate);
    }

    function setDefaultCreatorFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > MAX_CREATOR_FEE) revert InvalidFeeRate();
        defaultCreatorFeeRate = newRate;
        emit DefaultCreatorFeeRateUpdated(newRate);
    }

    /// @notice Whitelist or delist a token for market creation
    /// @dev WARNING: Only whitelist tokens with standard ERC-20 transfer behavior.
    ///      Fee-on-transfer and rebasing tokens are NOT supported and will break
    ///      market accounting (recorded amounts will diverge from actual balances).
    ///      Verify token contract before whitelisting.
    function setAllowedToken(address token, bool status) external onlyOwner {
        if (token == address(0)) revert InvalidAddress();
        allowedTokens[token] = status;
        emit TokenWhitelisted(token, status);
    }

    function upgradeMarketImplementation(address newImplementation) external onlyOwner {
        if (newImplementation == address(0)) revert InvalidAddress();
        marketBeacon.upgradeTo(newImplementation);
        emit BeaconUpgraded(newImplementation);
    }

    // ============ View Functions ============

    function getMarketsCount() external view returns (uint256) {
        return markets.length;
    }

    function getMarkets() external view returns (address[] memory) {
        return markets;
    }

    function getUserMarkets(address user) external view returns (address[] memory) {
        return userMarkets[user];
    }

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

    function getMarketImplementation() external view returns (address) {
        return marketBeacon.implementation();
    }

    // ============ Internal Functions ============

    function _createMarket(
        address token,
        string calldata statement,
        uint256 collateral,
        uint256 odds,
        uint256 creatorFeeRate,
        uint256 startTime,
        uint256 endTime
    ) internal returns (address market) {
        if (!allowedTokens[token]) revert TokenNotAllowed();
        if (collateral < MIN_COLLATERAL) revert InvalidAmount();
        // Timestamp validation mirrors market initialize; fail fast here for better UX
        if (startTime > 0 && startTime <= block.timestamp) revert InvalidTime();
        if (endTime > 0 && endTime <= block.timestamp) revert InvalidTime();
        if (startTime > 0 && endTime > 0 && startTime >= endTime) revert InvalidTime();

        bytes memory initData = abi.encodeWithSelector(
            ChallengerMarketV2.initialize.selector,
            msg.sender,
            token,
            statement,
            collateral,
            odds,
            platformFeeRate,
            creatorFeeRate,
            feeRecipient,
            startTime,
            endTime
        );

        market = address(new BeaconProxy(address(marketBeacon), initData));

        markets.push(market);
        userMarkets[msg.sender].push(market);
        isMarket[market] = true;

        emit MarketCreated(market, msg.sender, token, statement, collateral, odds, startTime, endTime);

        IERC20(token).safeTransferFrom(msg.sender, market, collateral);

        return market;
    }

    /// @dev Required by UUPS pattern
    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}
