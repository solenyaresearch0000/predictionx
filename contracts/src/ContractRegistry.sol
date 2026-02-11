// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/// @title ContractRegistry
/// @author FusionX Team
/// @notice Central registry for contract addresses - frontend reads from here
/// @dev Allows updating addresses on redeploy without changing frontend hooks
contract ContractRegistry is Ownable2Step {
    // ============ Events ============

    event ContractRegistered(string indexed name, address indexed contractAddress);
    event ContractUpdated(string indexed name, address indexed oldAddress, address indexed newAddress);
    event ContractRemoved(string indexed name, address indexed contractAddress);

    // ============ Errors ============

    error InvalidAddress();
    error ContractNotFound();
    error ContractAlreadyExists();

    // ============ State ============

    /// @notice Mapping of contract name to address
    mapping(string => address) private _contracts;

    /// @notice List of all registered contract names
    string[] private _contractNames;

    /// @notice Index lookup for contract names (for removal)
    mapping(string => uint256) private _nameIndex;

    /// @notice Check if a name is registered
    mapping(string => bool) private _isRegistered;

    // ============ Constructor ============

    constructor() Ownable(msg.sender) {}

    // ============ External Functions ============

    /// @notice Register a new contract
    /// @param name Human-readable contract name (e.g., "ChallengerFactory", "USDT")
    /// @param contractAddress Address of the contract
    function register(string calldata name, address contractAddress) external onlyOwner {
        if (contractAddress == address(0)) revert InvalidAddress();
        if (_isRegistered[name]) revert ContractAlreadyExists();

        _contracts[name] = contractAddress;
        _nameIndex[name] = _contractNames.length;
        _contractNames.push(name);
        _isRegistered[name] = true;

        emit ContractRegistered(name, contractAddress);
    }

    /// @notice Update an existing contract address
    /// @param name Contract name to update
    /// @param newAddress New contract address
    function update(string calldata name, address newAddress) external onlyOwner {
        if (newAddress == address(0)) revert InvalidAddress();
        if (!_isRegistered[name]) revert ContractNotFound();

        address oldAddress = _contracts[name];
        _contracts[name] = newAddress;

        emit ContractUpdated(name, oldAddress, newAddress);
    }

    /// @notice Remove a contract from registry
    /// @param name Contract name to remove
    function remove(string calldata name) external onlyOwner {
        if (!_isRegistered[name]) revert ContractNotFound();

        address contractAddress = _contracts[name];

        // Remove from names array (swap with last element)
        uint256 index = _nameIndex[name];
        uint256 lastIndex = _contractNames.length - 1;
        if (index != lastIndex) {
            string memory lastName = _contractNames[lastIndex];
            _contractNames[index] = lastName;
            _nameIndex[lastName] = index;
        }
        _contractNames.pop();

        // Clean up mappings
        delete _contracts[name];
        delete _nameIndex[name];
        delete _isRegistered[name];

        emit ContractRemoved(name, contractAddress);
    }

    /// @notice Batch register multiple contracts
    /// @param names Array of contract names
    /// @param addresses Array of contract addresses
    function batchRegister(
        string[] calldata names,
        address[] calldata addresses
    ) external onlyOwner {
        require(names.length == addresses.length, "Length mismatch");

        for (uint256 i = 0; i < names.length; i++) {
            if (addresses[i] == address(0)) revert InvalidAddress();
            if (_isRegistered[names[i]]) revert ContractAlreadyExists();

            _contracts[names[i]] = addresses[i];
            _nameIndex[names[i]] = _contractNames.length;
            _contractNames.push(names[i]);
            _isRegistered[names[i]] = true;

            emit ContractRegistered(names[i], addresses[i]);
        }
    }

    // ============ View Functions ============

    /// @notice Get contract address by name
    /// @param name Contract name
    /// @return Address of the contract (returns address(0) if not found)
    function get(string calldata name) external view returns (address) {
        return _contracts[name];
    }

    /// @notice Get contract address by name (reverts if not found)
    /// @param name Contract name
    /// @return Address of the contract
    function getStrict(string calldata name) external view returns (address) {
        if (!_isRegistered[name]) revert ContractNotFound();
        return _contracts[name];
    }

    /// @notice Check if a contract name is registered
    /// @param name Contract name
    /// @return True if registered
    function isRegistered(string calldata name) external view returns (bool) {
        return _isRegistered[name];
    }

    /// @notice Get all registered contract names
    /// @return Array of all contract names
    function getAllNames() external view returns (string[] memory) {
        return _contractNames;
    }

    /// @notice Get all contracts (names and addresses)
    /// @return names Array of contract names
    /// @return addresses Array of contract addresses
    function getAll() external view returns (
        string[] memory names,
        address[] memory addresses
    ) {
        uint256 length = _contractNames.length;
        names = new string[](length);
        addresses = new address[](length);

        for (uint256 i = 0; i < length; i++) {
            names[i] = _contractNames[i];
            addresses[i] = _contracts[_contractNames[i]];
        }
    }

    /// @notice Get count of registered contracts
    /// @return Number of registered contracts
    function count() external view returns (uint256) {
        return _contractNames.length;
    }
}
