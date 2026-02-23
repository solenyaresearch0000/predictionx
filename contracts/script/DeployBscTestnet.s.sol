// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import {ChallengerFactoryV2} from "../src/ChallengerFactoryV2.sol";
import {ChallengerMarketV2} from "../src/ChallengerMarketV2.sol";
import {ContractRegistry} from "../src/ContractRegistry.sol";

/// @title Deploy FusionX to BNB Testnet
/// @notice Deploys ContractRegistry, ChallengerFactoryV2, and mock USDT
/// @dev Run with: forge script script/DeployBscTestnet.s.sol:DeployBscTestnet --rpc-url bsc_testnet --broadcast -vvvv
contract DeployBscTestnet is Script {
    // Deployment addresses - set after deployment
    address public registry;
    address public factoryProxy;
    address public marketImpl;
    address public mockUsdt;

    function run() external {
        console.log("=== FusionX BNB Testnet Deployment ===");
        console.log("Deployer:", msg.sender);

        // BSC testnet requires minimum 0.1 gwei gas price
        vm.txGasPrice(5 gwei);
        vm.startBroadcast();

        // 1. Deploy ContractRegistry
        ContractRegistry registryContract = new ContractRegistry();
        registry = address(registryContract);
        console.log("ContractRegistry deployed:", registry);

        // 2. Deploy Market Implementation (for Beacon)
        ChallengerMarketV2 marketImplContract = new ChallengerMarketV2();
        marketImpl = address(marketImplContract);
        console.log("ChallengerMarketV2 implementation:", marketImpl);

        // 3. Deploy Factory Implementation
        ChallengerFactoryV2 factoryImpl = new ChallengerFactoryV2();
        console.log("ChallengerFactoryV2 implementation:", address(factoryImpl));

        // 4. Deploy Factory Proxy (UUPS)
        bytes memory initData = abi.encodeWithSelector(
            ChallengerFactoryV2.initialize.selector,
            msg.sender, // feeRecipient
            marketImpl // market implementation for beacon
        );
        ERC1967Proxy proxy = new ERC1967Proxy(address(factoryImpl), initData);
        factoryProxy = address(proxy);
        console.log("ChallengerFactoryV2 proxy:", factoryProxy);

        // 5. Deploy MockUSDT for testing
        MockUSDT usdt = new MockUSDT();
        mockUsdt = address(usdt);
        console.log("MockUSDT deployed:", mockUsdt);

        // 6. Register contracts in registry
        registryContract.register("ChallengerFactoryV2", factoryProxy);
        registryContract.register("MockUSDT", mockUsdt);
        registryContract.register("ChallengerMarketV2Impl", marketImpl);
        console.log("Contracts registered in registry");

        // 7. Whitelist MockUSDT in factory
        ChallengerFactoryV2(factoryProxy).setAllowedToken(mockUsdt, true);
        console.log("MockUSDT whitelisted in factory");

        vm.stopBroadcast();

        // Output summary
        console.log("\n=== Deployment Summary ===");
        console.log("Network: BNB Testnet (Chain ID: 97)");
        console.log("ContractRegistry:", registry);
        console.log("ChallengerFactoryV2 (proxy):", factoryProxy);
        console.log("ChallengerMarketV2 (impl):", marketImpl);
        console.log("MockUSDT:", mockUsdt);
        console.log("\nAdd these to frontend .env:");
        console.log("VITE_CONTRACT_REGISTRY=", registry);
        console.log("VITE_FACTORY_ADDRESS=", factoryProxy);
        console.log("VITE_USDT_ADDRESS=", mockUsdt);
    }
}

/// @notice Simple mock USDT for testnet
contract MockUSDT {
    string public name = "Mock USDT";
    string public symbol = "mUSDT";
    uint8 public decimals = 18;
    uint256 public totalSupply;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor() {
        // Mint 1M tokens to deployer for testing
        _mint(msg.sender, 1_000_000 * 10**18);
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _mint(address to, uint256 amount) internal {
        balanceOf[to] += amount;
        totalSupply += amount;
        emit Transfer(address(0), to, amount);
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        return true;
    }
}
