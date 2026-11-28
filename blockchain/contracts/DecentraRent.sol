// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @title DecentraRent
/// @notice Decentralized real estate rental platform (academic prototype, test ETH only).
/// @dev Task 3.2: property management section only. Rental requests, agreements and
///      payments are added in the next tasks. Long descriptions and images live off-chain;
///      only their keccak256 hash (and an optional URI) is stored here.
contract DecentraRent is Ownable, Pausable {
    // =====================================================================
    // Errors
    // =====================================================================

    error EmptyField(string field);
    error FieldTooLong(string field, uint256 maxBytes);
    error InvalidRent();
    error InvalidMetadataHash();
    error PropertyNotFound(uint256 propertyId);
    error NotPropertyOwner(uint256 propertyId, address caller);
    error PropertyLocked(uint256 propertyId);

    // =====================================================================
    // Types
    // =====================================================================

    /// @notice Data supplied by the owner when registering or updating a property.
    struct PropertyInput {
        string title;
        string location;
        uint256 monthlyRent; // in wei
        bytes32 metadataHash; // keccak256 of the off-chain metadata JSON
        string metadataURI; // optional pointer to that JSON (may be empty)
    }

    /// @notice A property as stored on-chain.
    struct Property {
        uint256 id;
        // Packed together in a single storage slot (20 + 8 + 4 bytes):
        address owner;
        uint64 createdAt;
        uint32 version; // bumps when the rent changes (and, later, when an agreement is created)
        bool isAvailable; // open for rental requests
        uint256 monthlyRent; // in wei
        uint256 activeAgreementId; // 0 = none; non-zero locks the property (used from Task 3.3/3.4)
        bytes32 metadataHash;
        string title;
        string location;
        string metadataURI;
    }

    // =====================================================================
    // Constants and storage
    // =====================================================================

    uint256 public constant MAX_TITLE_BYTES = 100;
    uint256 public constant MAX_LOCATION_BYTES = 100;
    uint256 public constant MAX_METADATA_URI_BYTES = 128;

    /// @dev Number of properties ever registered. IDs start at 1, so 0 means "none".
    uint256 private _propertyCount;

    /// @dev property ID => property.
    mapping(uint256 => Property) private _properties;

    /// @dev owner address => IDs of the properties they registered.
    mapping(address => uint256[]) private _propertyIdsByOwner;

    // =====================================================================
    // Events
    // =====================================================================

    event PropertyRegistered(
        uint256 indexed propertyId,
        address indexed propertyOwner,
        uint256 monthlyRent,
        bytes32 metadataHash
    );

    event PropertyUpdated(
        uint256 indexed propertyId,
        uint256 monthlyRent,
        bytes32 metadataHash,
        uint32 version
    );

    event PropertyAvailabilityChanged(uint256 indexed propertyId, bool isAvailable);

    // =====================================================================
    // Modifiers
    // =====================================================================

    /// Reverts unless the property exists and the caller owns it.
    modifier onlyPropertyOwner(uint256 propertyId) {
        if (_property(propertyId).owner != msg.sender) {
            revert NotPropertyOwner(propertyId, msg.sender);
        }
        _;
    }

    /// Reverts if the property has an active rental agreement (it must not change then).
    modifier propertyNotLocked(uint256 propertyId) {
        if (_properties[propertyId].activeAgreementId != 0) {
            revert PropertyLocked(propertyId);
        }
        _;
    }

    // =====================================================================
    // Constructor
    // =====================================================================

    /// @dev The deployer becomes the admin, who can only pause and unpause.
    constructor() Ownable(msg.sender) {}

    // =====================================================================
    // A. Property management
    // =====================================================================

    /// @notice Publish a new property. The caller becomes its owner.
    /// @param input Title, short location, monthly rent in wei and the off-chain metadata reference.
    /// @return propertyId The newly assigned property ID.
    function registerProperty(PropertyInput calldata input)
        external
        whenNotPaused
        returns (uint256 propertyId)
    {
        _validateInput(input);

        propertyId = ++_propertyCount;

        Property storage p = _properties[propertyId];
        p.id = propertyId;
        p.owner = msg.sender;
        p.createdAt = uint64(block.timestamp);
        p.isAvailable = true;
        p.monthlyRent = input.monthlyRent;
        p.metadataHash = input.metadataHash;
        p.title = input.title;
        p.location = input.location;
        p.metadataURI = input.metadataURI;

        _propertyIdsByOwner[msg.sender].push(propertyId);

        emit PropertyRegistered(propertyId, msg.sender, input.monthlyRent, input.metadataHash);
    }

    /// @notice Update a property's listing data. Not allowed during an active agreement.
    /// @param propertyId The property to update.
    /// @param input The new values (all fields are replaced).
    function updateProperty(uint256 propertyId, PropertyInput calldata input)
        external
        whenNotPaused
        onlyPropertyOwner(propertyId)
        propertyNotLocked(propertyId)
    {
        _validateInput(input);

        Property storage p = _properties[propertyId];

        // A new rent changes the terms, so older pending requests must become stale.
        if (p.monthlyRent != input.monthlyRent) {
            p.monthlyRent = input.monthlyRent;
            p.version += 1;
        }
        p.metadataHash = input.metadataHash;
        p.title = input.title;
        p.location = input.location;
        p.metadataURI = input.metadataURI;

        emit PropertyUpdated(propertyId, input.monthlyRent, input.metadataHash, p.version);
    }

    /// @notice Open or close a property for new rental requests.
    /// @dev A property with an active agreement is locked and cannot change availability.
    /// @param propertyId The property to change.
    /// @param isAvailable True to accept requests, false to stop accepting them.
    function changePropertyAvailability(uint256 propertyId, bool isAvailable)
        external
        whenNotPaused
        onlyPropertyOwner(propertyId)
        propertyNotLocked(propertyId)
    {
        _properties[propertyId].isAvailable = isAvailable;
        emit PropertyAvailabilityChanged(propertyId, isAvailable);
    }

    /// @notice Return one property.
    /// @param propertyId The property ID (starts at 1).
    function getProperty(uint256 propertyId) external view returns (Property memory) {
        return _property(propertyId);
    }

    /// @notice Number of registered properties (the highest ID).
    function getPropertyCount() external view returns (uint256) {
        return _propertyCount;
    }

    /// @notice Return every property. Intended for off-chain reads (eth_call) on a prototype.
    /// @dev Cost grows with the number of properties; prefer getProperties for real use.
    function getAllProperties() external view returns (Property[] memory result) {
        uint256 count = _propertyCount;
        result = new Property[](count);
        for (uint256 i = 0; i < count; ++i) {
            result[i] = _properties[i + 1];
        }
    }

    /// @notice Return a page of properties.
    /// @param offset Zero-based position of the first property to return.
    /// @param limit Maximum number of properties to return.
    function getProperties(uint256 offset, uint256 limit)
        external
        view
        returns (Property[] memory result)
    {
        uint256 count = _propertyCount;
        if (offset >= count || limit == 0) {
            return new Property[](0);
        }
        if (limit > count - offset) {
            limit = count - offset;
        }
        result = new Property[](limit);
        for (uint256 i = 0; i < limit; ++i) {
            result[i] = _properties[offset + i + 1];
        }
    }

    /// @notice Return all properties registered by one owner.
    /// @param account The owner's wallet address.
    function getPropertiesByOwner(address account) external view returns (Property[] memory result) {
        uint256[] storage ids = _propertyIdsByOwner[account];
        uint256 length = ids.length;
        result = new Property[](length);
        for (uint256 i = 0; i < length; ++i) {
            result[i] = _properties[ids[i]];
        }
    }

    // =====================================================================
    // Administration
    // =====================================================================

    /// @notice Emergency stop for state-changing functions. Admin only.
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resume normal operation. Admin only.
    function unpause() external onlyOwner {
        _unpause();
    }

    // =====================================================================
    // Internal helpers
    // =====================================================================

    /// @dev Returns a storage reference to an existing property, or reverts.
    function _property(uint256 propertyId) private view returns (Property storage) {
        if (propertyId == 0 || propertyId > _propertyCount) {
            revert PropertyNotFound(propertyId);
        }
        return _properties[propertyId];
    }

    function _validateInput(PropertyInput calldata input) private pure {
        _requireText("title", input.title, MAX_TITLE_BYTES);
        _requireText("location", input.location, MAX_LOCATION_BYTES);
        if (input.monthlyRent == 0) revert InvalidRent();
        if (input.metadataHash == bytes32(0)) revert InvalidMetadataHash();
        if (bytes(input.metadataURI).length > MAX_METADATA_URI_BYTES) {
            revert FieldTooLong("metadataURI", MAX_METADATA_URI_BYTES);
        }
    }

    function _requireText(string memory field, string calldata value, uint256 maxBytes) private pure {
        uint256 length = bytes(value).length;
        if (length == 0) revert EmptyField(field);
        if (length > maxBytes) revert FieldTooLong(field, maxBytes);
    }
}