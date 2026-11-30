// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";

/// @title DecentraRent
/// @notice Local-test-ETH rental prototype. Property, request, agreement, and payment
///         state is kept in one contract to keep local deployment and frontend wiring small.
/// @dev Descriptions and images remain off-chain. Payments are credited internally and
///      withdrawn by their beneficiaries; this is not a real-world rental or payment service.
contract DecentraRent is ERC721URIStorage, Ownable, Pausable, ReentrancyGuard {
    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error EmptyField(string field);
    error FieldTooLong(string field, uint256 maxBytes);
    error InvalidRent();
    error InvalidMetadataHash();
    error InvalidPeriodConfiguration();
    error UnsupportedChain(uint256 chainId);
    error OwnershipRenunciationDisabled();
    error InvalidDuration(uint8 durationMonths);
    error PropertyNotFound(uint256 propertyId);
    error NotPropertyOwner(uint256 propertyId, address caller);
    error PropertyUnavailable(uint256 propertyId);
    error PropertyHasOpenRequests(uint256 propertyId);
    error PropertyLocked(uint256 propertyId);
    error CannotRequestOwnProperty(uint256 propertyId);
    error DuplicateOpenRequest(uint256 propertyId, address tenant);
    error RentalRequestNotFound(uint256 requestId);
    error RentalAgreementNotFound(uint256 agreementId);
    error RentalRequestNotOpen(uint256 requestId);
    error StaleRentalRequest(uint256 requestId);
    error NotRequestTenant(uint256 requestId, address caller);
    error NotAgreementTenant(uint256 agreementId, address caller);
    error NotAgreementParticipant(uint256 agreementId, address caller);
    error AgreementNotPending(uint256 agreementId);
    error AgreementNotActive(uint256 agreementId);
    error ActivationDeadlineNotReached(uint256 agreementId);
    error ActivationDeadlinePassed(uint256 agreementId);
    error IncorrectPayment(uint256 expected, uint256 received);
    error NoRentPeriodDue(uint256 agreementId);
    error RentPaymentTooEarly(uint256 agreementId, uint256 earliestPaymentTime);
    error AgreementTermNotComplete(uint256 agreementId);
    error UnpaidRentPeriods(uint256 agreementId);
    error NoDefaultToTerminate(uint256 agreementId);
    error NoWithdrawableBalance(address account);
    error EtherTransferFailed(address recipient, uint256 amount);
    error PropertyOwnershipOutOfSync(uint256 propertyId, address recordedOwner, address tokenOwner);

    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    struct PropertyInput {
        string title;
        string location;
        uint256 monthlyRent; // wei
        bytes32 metadataHash;
        string metadataURI;
    }

    struct Property {
        uint256 id;
        address owner;
        uint64 createdAt;
        uint32 version;
        bool isAvailable;
        uint256 monthlyRent;
        uint256 activeAgreementId; // 0 when no Pending or Active agreement exists
        bytes32 metadataHash;
        string title;
        string location;
        string metadataURI;
    }

    enum RequestStatus {
        Open,
        Accepted,
        Rejected,
        Withdrawn
    }

    enum AgreementStatus {
        Pending,
        Active,
        Completed,
        Cancelled
    }

    enum CancelReason {
        None,
        NotActivated,
        Default,
        OwnerCancelled
    }

    struct RentalRequest {
        uint256 id;
        uint256 propertyId;
        address tenant;
        uint8 durationMonths;
        RequestStatus status;
        uint64 createdAt;
        uint32 propertyVersion;
    }

    struct RentalAgreement {
        uint256 id;
        uint256 propertyId;
        uint256 requestId;
        address owner;
        address tenant;
        uint256 monthlyRent;
        uint256 deposit;
        uint8 durationMonths;
        uint64 createdAt;
        uint64 activationDeadline;
        uint64 startDate;
        uint64 endDate;
        uint8 paidPeriods;
        AgreementStatus status;
        CancelReason cancelReason;
    }

    struct Payment {
        uint256 agreementId;
        uint8 periodIndex;
        address tenant;
        uint256 amount;
        uint64 timestamp;
        bool late;
    }

    // ---------------------------------------------------------------------
    // Configuration and storage
    // ---------------------------------------------------------------------

    uint256 public constant MAX_TITLE_BYTES = 100;
    uint256 public constant MAX_LOCATION_BYTES = 100;
    uint256 public constant MAX_METADATA_URI_BYTES = 128;
    uint8 public constant MAX_DURATION_MONTHS = 12;
    uint64 public constant ACTIVATION_PERIOD = 3 days;

    uint64 public immutable BILLING_PERIOD;
    uint64 public immutable GRACE_PERIOD;

    uint256 private _propertyCount;
    uint256 private _requestCount;
    uint256 private _agreementCount;

    mapping(uint256 => Property) private _properties;
    mapping(address => uint256[]) private _propertyIdsByOwner;
    mapping(uint256 => uint256) private _propertyOwnerIndex;
    mapping(uint256 => uint256) private _openRequestCountByProperty;
    mapping(address => mapping(uint256 => uint256)) private _openRequestIdByTenant;

    mapping(uint256 => RentalRequest) private _rentalRequests;
    mapping(address => uint256[]) private _requestIdsByTenant;
    mapping(address => uint256[]) private _requestIdsByOwner;
    mapping(uint256 => uint256) private _agreementIdByRequest;

    mapping(uint256 => RentalAgreement) private _rentalAgreements;
    mapping(address => uint256[]) private _agreementIdsByTenant;
    mapping(address => uint256[]) private _agreementIdsByOwner;
    mapping(uint256 => Payment[]) private _paymentHistory;

    /// @notice ETH owed to each beneficiary. Funds are sent only by withdraw().
    mapping(address => uint256) public pendingWithdrawals;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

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
    event PropertyNFTMinted(uint256 indexed propertyId, uint256 indexed tokenId, address indexed initialOwner, string metadataURI);
    event PropertyOwnerChanged(uint256 indexed propertyId, address indexed previousOwner, address indexed newOwner);

    event RentalRequestCreated(
        uint256 indexed requestId,
        uint256 indexed propertyId,
        address indexed tenant,
        uint8 durationMonths,
        uint32 propertyVersion
    );
    event RentalRequestAccepted(
        uint256 indexed requestId,
        uint256 indexed propertyId,
        uint256 indexed agreementId
    );
    event RentalRequestRejected(uint256 indexed requestId, uint256 indexed propertyId);
    event RentalRequestCancelled(uint256 indexed requestId, uint256 indexed propertyId);
    /// @dev Acceptance invalidates every other still-open request by advancing the property version.
    ///      This single event avoids a gas-unbounded loop that emits one rejection per request.
    event CompetingRentalRequestsInvalidated(
        uint256 indexed propertyId,
        uint256 indexed acceptedRequestId,
        uint32 newPropertyVersion
    );

    event RentalAgreementCreated(
        uint256 indexed agreementId,
        uint256 indexed requestId,
        uint256 indexed propertyId,
        address owner,
        address tenant,
        uint256 monthlyRent,
        uint256 deposit,
        uint8 durationMonths,
        uint64 activationDeadline
    );
    event RentalAgreementActivated(
        uint256 indexed agreementId,
        uint64 startDate,
        uint64 endDate,
        uint256 deposit
    );
    event RentalAgreementCompleted(uint256 indexed agreementId, uint256 indexed propertyId);
    event RentalAgreementCancelled(
        uint256 indexed agreementId,
        uint256 indexed propertyId,
        CancelReason reason
    );
    event RentPaid(
        uint256 indexed agreementId,
        uint8 indexed periodIndex,
        address indexed tenant,
        uint256 amount,
        uint64 timestamp,
        bool late
    );
    event BalanceWithdrawn(address indexed beneficiary, uint256 amount);

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier propertyExists(uint256 propertyId) {
        _property(propertyId);
        _;
    }

    modifier onlyPropertyOwner(uint256 propertyId) {
        if (_property(propertyId).owner != msg.sender) {
            revert NotPropertyOwner(propertyId, msg.sender);
        }
        _;
    }

    modifier propertyHasNoOpenActivity(uint256 propertyId) {
        Property storage p = _property(propertyId);
        if (p.activeAgreementId != 0) revert PropertyLocked(propertyId);
        if (_openRequestCountByProperty[propertyId] != 0) {
            revert PropertyHasOpenRequests(propertyId);
        }
        _;
    }

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    /// @param billingPeriod_ Seconds in one billing period (local deployment uses 30 days).
    /// @param gracePeriod_ Seconds after a due date before default termination (local uses 3 days).
    constructor(uint64 billingPeriod_, uint64 gracePeriod_)
        ERC721("DecentraRent Property", "DRP")
        Ownable(msg.sender)
    {
        if (block.chainid != 31337) revert UnsupportedChain(block.chainid);
        if (billingPeriod_ != 30 days || gracePeriod_ != 3 days) {
            revert InvalidPeriodConfiguration();
        }
        BILLING_PERIOD = billingPeriod_;
        GRACE_PERIOD = gracePeriod_;
    }

    // ---------------------------------------------------------------------
    // Property management (preserved from Task 3.2)
    // ---------------------------------------------------------------------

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
        _propertyOwnerIndex[propertyId] = _propertyIdsByOwner[msg.sender].length;
        _propertyIdsByOwner[msg.sender].push(propertyId);
        _setTokenURI(propertyId, input.metadataURI);

        emit PropertyRegistered(propertyId, msg.sender, input.monthlyRent, input.metadataHash);
        emit PropertyAvailabilityChanged(propertyId, true);
        _safeMint(msg.sender, propertyId);
        emit PropertyNFTMinted(propertyId, propertyId, msg.sender, input.metadataURI);
    }

    function updateProperty(uint256 propertyId, PropertyInput calldata input)
        external
        whenNotPaused
        onlyPropertyOwner(propertyId)
        propertyHasNoOpenActivity(propertyId)
    {
        _validateInput(input);
        Property storage p = _properties[propertyId];
        if (!p.isAvailable) revert PropertyUnavailable(propertyId);
        if (p.monthlyRent != input.monthlyRent) {
            p.monthlyRent = input.monthlyRent;
            ++p.version;
        }
        p.metadataHash = input.metadataHash;
        p.title = input.title;
        p.location = input.location;
        p.metadataURI = input.metadataURI;
        _setTokenURI(propertyId, input.metadataURI);
        emit PropertyUpdated(propertyId, input.monthlyRent, input.metadataHash, p.version);
    }

    function changePropertyAvailability(uint256 propertyId, bool isAvailable)
        external
        whenNotPaused
        onlyPropertyOwner(propertyId)
        propertyHasNoOpenActivity(propertyId)
    {
        _properties[propertyId].isAvailable = isAvailable;
        emit PropertyAvailabilityChanged(propertyId, isAvailable);
    }

    function getProperty(uint256 propertyId) external view returns (Property memory) {
        return _property(propertyId);
    }

    function getPropertyCount() external view returns (uint256) {
        return _propertyCount;
    }

    /// @notice Property IDs and ERC-721 token IDs are intentionally identical.
    function propertyTokenId(uint256 propertyId) external view propertyExists(propertyId) returns (uint256) {
        return propertyId;
    }

    function getAllProperties() external view returns (Property[] memory result) {
        return _getProperties(0, _propertyCount);
    }

    function getProperties(uint256 offset, uint256 limit)
        external
        view
        returns (Property[] memory result)
    {
        return _getProperties(offset, limit);
    }

    function getPropertiesByOwner(address account) external view returns (Property[] memory result) {
        uint256[] storage ids = _propertyIdsByOwner[account];
        result = new Property[](ids.length);
        for (uint256 i; i < ids.length; ++i) result[i] = _properties[ids[i]];
    }

    // ---------------------------------------------------------------------
    // Rental request management
    // ---------------------------------------------------------------------

    function createRentalRequest(uint256 propertyId, uint8 durationMonths)
        external
        whenNotPaused
        propertyExists(propertyId)
        returns (uint256 requestId)
    {
        Property storage p = _properties[propertyId];
        if (!p.isAvailable || p.activeAgreementId != 0) revert PropertyUnavailable(propertyId);
        if (p.owner == msg.sender) revert CannotRequestOwnProperty(propertyId);
        if (durationMonths == 0 || durationMonths > MAX_DURATION_MONTHS) {
            revert InvalidDuration(durationMonths);
        }
        uint256 previousRequestId = _openRequestIdByTenant[msg.sender][propertyId];
        if (previousRequestId != 0) {
            RentalRequest storage previousRequest = _rentalRequests[previousRequestId];
            if (_effectiveRequestStatus(previousRequest) == RequestStatus.Open) {
                revert DuplicateOpenRequest(propertyId, msg.sender);
            }
        }

        requestId = ++_requestCount;
        _rentalRequests[requestId] = RentalRequest({
            id: requestId,
            propertyId: propertyId,
            tenant: msg.sender,
            durationMonths: durationMonths,
            status: RequestStatus.Open,
            createdAt: uint64(block.timestamp),
            propertyVersion: p.version
        });
        _requestIdsByTenant[msg.sender].push(requestId);
        _requestIdsByOwner[p.owner].push(requestId);
        _openRequestIdByTenant[msg.sender][propertyId] = requestId;
        ++_openRequestCountByProperty[propertyId];

        emit RentalRequestCreated(requestId, propertyId, msg.sender, durationMonths, p.version);
    }

    function acceptRentalRequest(uint256 requestId)
        external
        whenNotPaused
        returns (uint256 agreementId)
    {
        RentalRequest storage request = _request(requestId);
        Property storage p = _property(request.propertyId);
        if (p.owner != msg.sender) revert NotPropertyOwner(request.propertyId, msg.sender);
        if (_effectiveRequestStatus(request) != RequestStatus.Open) {
            revert RentalRequestNotOpen(requestId);
        }
        if (isRequestStale(requestId)) revert StaleRentalRequest(requestId);
        if (!p.isAvailable || p.activeAgreementId != 0) revert PropertyUnavailable(request.propertyId);

        request.status = RequestStatus.Accepted;
        _openRequestIdByTenant[request.tenant][request.propertyId] = 0;
        // O(1) invalidation: other requests retain their snapshot version and read as Rejected.
        _openRequestCountByProperty[request.propertyId] = 0;
        ++p.version;

        agreementId = ++_agreementCount;
        uint64 deadline = uint64(block.timestamp + ACTIVATION_PERIOD);
        _rentalAgreements[agreementId] = RentalAgreement({
            id: agreementId,
            propertyId: request.propertyId,
            requestId: requestId,
            owner: p.owner,
            tenant: request.tenant,
            monthlyRent: p.monthlyRent,
            deposit: p.monthlyRent,
            durationMonths: request.durationMonths,
            createdAt: uint64(block.timestamp),
            activationDeadline: deadline,
            startDate: 0,
            endDate: 0,
            paidPeriods: 0,
            status: AgreementStatus.Pending,
            cancelReason: CancelReason.None
        });
        p.activeAgreementId = agreementId;
        p.isAvailable = false;
        _agreementIdByRequest[requestId] = agreementId;
        _agreementIdsByTenant[request.tenant].push(agreementId);
        _agreementIdsByOwner[p.owner].push(agreementId);

        emit RentalRequestAccepted(requestId, request.propertyId, agreementId);
        emit CompetingRentalRequestsInvalidated(request.propertyId, requestId, p.version);
        emit PropertyAvailabilityChanged(request.propertyId, false);
        emit RentalAgreementCreated(
            agreementId,
            requestId,
            request.propertyId,
            p.owner,
            request.tenant,
            p.monthlyRent,
            p.monthlyRent,
            request.durationMonths,
            deadline
        );
    }

    function rejectRentalRequest(uint256 requestId) external whenNotPaused {
        RentalRequest storage request = _request(requestId);
        Property storage p = _property(request.propertyId);
        if (p.owner != msg.sender) revert NotPropertyOwner(request.propertyId, msg.sender);
        if (_effectiveRequestStatus(request) != RequestStatus.Open) {
            revert RentalRequestNotOpen(requestId);
        }
        request.status = RequestStatus.Rejected;
        _openRequestIdByTenant[request.tenant][request.propertyId] = 0;
        --_openRequestCountByProperty[request.propertyId];
        emit RentalRequestRejected(requestId, request.propertyId);
    }

    function cancelRentalRequest(uint256 requestId) external whenNotPaused {
        RentalRequest storage request = _request(requestId);
        if (request.tenant != msg.sender) revert NotRequestTenant(requestId, msg.sender);
        if (_effectiveRequestStatus(request) != RequestStatus.Open) {
            revert RentalRequestNotOpen(requestId);
        }
        request.status = RequestStatus.Withdrawn;
        _openRequestIdByTenant[msg.sender][request.propertyId] = 0;
        --_openRequestCountByProperty[request.propertyId];
        emit RentalRequestCancelled(requestId, request.propertyId);
    }

    function isRequestStale(uint256 requestId) public view returns (bool) {
        RentalRequest storage request = _request(requestId);
        Property storage p = _properties[request.propertyId];
        return request.status != RequestStatus.Open || request.propertyVersion != p.version || !p.isAvailable;
    }

    function getRentalRequest(uint256 requestId) external view returns (RentalRequest memory result) {
        RentalRequest storage request = _request(requestId);
        result = request;
        result.status = _effectiveRequestStatus(request);
    }

    function getRentalRequestsByTenant(address tenant)
        external
        view
        returns (RentalRequest[] memory result)
    {
        return _getRequests(_requestIdsByTenant[tenant]);
    }

    function getRentalRequestsByOwner(address propertyOwner)
        external
        view
        returns (RentalRequest[] memory result)
    {
        return _getRequests(_requestIdsByOwner[propertyOwner]);
    }

    // ---------------------------------------------------------------------
    // Agreement lifecycle and payments
    // ---------------------------------------------------------------------

    /// @notice Tenant activates a Pending agreement with one month's deposit plus first rent.
    function activateAgreement(uint256 agreementId) external payable whenNotPaused {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (agreement.tenant != msg.sender) revert NotAgreementTenant(agreementId, msg.sender);
        if (agreement.status != AgreementStatus.Pending) revert AgreementNotPending(agreementId);
        if (block.timestamp > agreement.activationDeadline) {
            revert ActivationDeadlinePassed(agreementId);
        }
        uint256 required = agreement.deposit + agreement.monthlyRent;
        if (msg.value != required) revert IncorrectPayment(required, msg.value);

        uint64 start = uint64(block.timestamp);
        uint64 end = uint64(uint256(start) + uint256(agreement.durationMonths) * BILLING_PERIOD);
        agreement.startDate = start;
        agreement.endDate = end;
        agreement.paidPeriods = 1; // period zero is included in activation value
        agreement.status = AgreementStatus.Active;
        pendingWithdrawals[agreement.owner] += agreement.monthlyRent;
        _recordPayment(agreement, 0, agreement.monthlyRent, false);

        emit RentalAgreementActivated(agreementId, start, end, agreement.deposit);
    }

    /// @notice Record one sequential rent period. Periods can be prepaid at most one period ahead.
    function payMonthlyRent(uint256 agreementId) external payable whenNotPaused {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (agreement.tenant != msg.sender) revert NotAgreementTenant(agreementId, msg.sender);
        if (agreement.status != AgreementStatus.Active) revert AgreementNotActive(agreementId);
        if (agreement.paidPeriods >= agreement.durationMonths) revert NoRentPeriodDue(agreementId);
        if (msg.value != agreement.monthlyRent) {
            revert IncorrectPayment(agreement.monthlyRent, msg.value);
        }

        uint8 periodIndex = agreement.paidPeriods;
        uint256 dueDate = uint256(agreement.startDate) + uint256(periodIndex) * BILLING_PERIOD;
        uint256 earliestPayment = dueDate - BILLING_PERIOD;
        if (block.timestamp < earliestPayment) {
            revert RentPaymentTooEarly(agreementId, earliestPayment);
        }
        bool late = block.timestamp > dueDate + GRACE_PERIOD;

        ++agreement.paidPeriods;
        pendingWithdrawals[agreement.owner] += msg.value;
        _recordPayment(agreement, periodIndex, msg.value, late);
    }

    /// @notice Permissionless cleanup after a tenant misses the activation deadline.
    function cancelExpiredAgreement(uint256 agreementId) external {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (agreement.status != AgreementStatus.Pending) revert AgreementNotPending(agreementId);
        if (block.timestamp <= agreement.activationDeadline) {
            revert ActivationDeadlineNotReached(agreementId);
        }
        _cancelAgreement(agreement, CancelReason.NotActivated);
    }

    /// @notice The property owner may cancel an unactivated reservation.
    function cancelPendingAgreement(uint256 agreementId) external whenNotPaused {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (agreement.owner != msg.sender) {
            revert NotPropertyOwner(agreement.propertyId, msg.sender);
        }
        if (agreement.status != AgreementStatus.Pending) revert AgreementNotPending(agreementId);
        _cancelAgreement(agreement, CancelReason.OwnerCancelled);
    }

    /// @notice Owner can terminate only after the next unpaid period exceeds its grace window.
    function terminateForDefault(uint256 agreementId) external whenNotPaused {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (agreement.owner != msg.sender) {
            revert NotPropertyOwner(agreement.propertyId, msg.sender);
        }
        if (agreement.status != AgreementStatus.Active) revert AgreementNotActive(agreementId);
        if (agreement.paidPeriods >= agreement.durationMonths) revert NoDefaultToTerminate(agreementId);

        uint256 dueDate = uint256(agreement.startDate) + uint256(agreement.paidPeriods) * BILLING_PERIOD;
        if (block.timestamp <= dueDate + GRACE_PERIOD) revert NoDefaultToTerminate(agreementId);

        pendingWithdrawals[agreement.owner] += agreement.deposit;
        agreement.deposit = 0;
        _cancelAgreement(agreement, CancelReason.Default);
    }

    /// @notice Either agreement party may complete after the full term and all rent is paid.
    function completeAgreement(uint256 agreementId) external whenNotPaused {
        RentalAgreement storage agreement = _agreement(agreementId);
        if (msg.sender != agreement.owner && msg.sender != agreement.tenant) {
            revert NotAgreementParticipant(agreementId, msg.sender);
        }
        if (agreement.status != AgreementStatus.Active) revert AgreementNotActive(agreementId);
        if (block.timestamp < agreement.endDate) revert AgreementTermNotComplete(agreementId);
        if (agreement.paidPeriods != agreement.durationMonths) {
            revert UnpaidRentPeriods(agreementId);
        }

        agreement.status = AgreementStatus.Completed;
        pendingWithdrawals[agreement.tenant] += agreement.deposit;
        agreement.deposit = 0;
        _releaseProperty(agreement);
        emit RentalAgreementCompleted(agreementId, agreement.propertyId);
    }

    function getRentalAgreement(uint256 agreementId)
        external
        view
        returns (RentalAgreement memory)
    {
        return _agreement(agreementId);
    }

    function getRentalAgreementByRequest(uint256 requestId)
        external
        view
        returns (RentalAgreement memory)
    {
        _request(requestId);
        uint256 agreementId = _agreementIdByRequest[requestId];
        if (agreementId == 0) revert RentalAgreementNotFound(0);
        return _rentalAgreements[agreementId];
    }

    function getRentalAgreementsByTenant(address tenant)
        external
        view
        returns (RentalAgreement[] memory result)
    {
        return _getAgreements(_agreementIdsByTenant[tenant]);
    }

    function getRentalAgreementsByOwner(address propertyOwner)
        external
        view
        returns (RentalAgreement[] memory result)
    {
        return _getAgreements(_agreementIdsByOwner[propertyOwner]);
    }

    function getPaymentHistory(uint256 agreementId) external view returns (Payment[] memory) {
        _agreement(agreementId);
        return _paymentHistory[agreementId];
    }

    // ---------------------------------------------------------------------
    // Pull-payment withdrawal and administration
    // ---------------------------------------------------------------------

    /// @notice Withdraw rent credits or a deposit refund/forfeiture. Available while paused.
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NoWithdrawableBalance(msg.sender);

        pendingWithdrawals[msg.sender] = 0; // effects before interaction
        (bool success,) = payable(msg.sender).call{value: amount}("");
        if (!success) revert EtherTransferFailed(msg.sender, amount);
        emit BalanceWithdrawn(msg.sender, amount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /// @dev The administrator must remain able to unpause after an emergency.
    function renounceOwnership() public pure override {
        revert OwnershipRenunciationDisabled();
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    function _property(uint256 propertyId) private view returns (Property storage) {
        if (propertyId == 0 || propertyId > _propertyCount) revert PropertyNotFound(propertyId);
        return _properties[propertyId];
    }

    function _request(uint256 requestId) private view returns (RentalRequest storage) {
        if (requestId == 0 || requestId > _requestCount) revert RentalRequestNotFound(requestId);
        return _rentalRequests[requestId];
    }

    function _agreement(uint256 agreementId) private view returns (RentalAgreement storage) {
        if (agreementId == 0 || agreementId > _agreementCount) {
            revert RentalAgreementNotFound(agreementId);
        }
        return _rentalAgreements[agreementId];
    }

    function _effectiveRequestStatus(RentalRequest storage request)
        private
        view
        returns (RequestStatus)
    {
        if (
            request.status == RequestStatus.Open
                && request.propertyVersion != _properties[request.propertyId].version
        ) return RequestStatus.Rejected;
        return request.status;
    }

    function _cancelAgreement(RentalAgreement storage agreement, CancelReason reason) private {
        agreement.status = AgreementStatus.Cancelled;
        agreement.cancelReason = reason;
        _releaseProperty(agreement);
        emit RentalAgreementCancelled(agreement.id, agreement.propertyId, reason);
    }

    function _releaseProperty(RentalAgreement storage agreement) private {
        Property storage p = _properties[agreement.propertyId];
        p.activeAgreementId = 0;
        p.isAvailable = true;
        ++p.version;
        emit PropertyAvailabilityChanged(agreement.propertyId, true);
    }

    function _recordPayment(
        RentalAgreement storage agreement,
        uint8 periodIndex,
        uint256 amount,
        bool late
    ) private {
        uint64 timestamp = uint64(block.timestamp);
        _paymentHistory[agreement.id].push(
            Payment({
                agreementId: agreement.id,
                periodIndex: periodIndex,
                tenant: agreement.tenant,
                amount: amount,
                timestamp: timestamp,
                late: late
            })
        );
        emit RentPaid(agreement.id, periodIndex, agreement.tenant, amount, timestamp, late);
    }

    /// @dev ERC-721 owner is canonical. Keep the legacy Property.owner field and owner index in sync.
    ///      The hook applies to transferFrom, safeTransferFrom, and approved-operator transfers.
    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = _ownerOf(tokenId);
        bool ownershipTransfer = from != address(0) && to != address(0);

        if (ownershipTransfer) {
            Property storage p = _property(tokenId);
            if (p.owner != from) revert PropertyOwnershipOutOfSync(tokenId, p.owner, from);
            if (_openRequestCountByProperty[tokenId] != 0) revert PropertyHasOpenRequests(tokenId);
            if (p.activeAgreementId != 0) revert PropertyLocked(tokenId);
            _requireNotPaused();
        }

        address previousOwner = super._update(to, tokenId, auth);
        if (ownershipTransfer && from != to) {
            Property storage p = _properties[tokenId];
            p.owner = to;
            _movePropertyOwner(from, to, tokenId);
            emit PropertyOwnerChanged(tokenId, from, to);
        }
        return previousOwner;
    }

    function _movePropertyOwner(address from, address to, uint256 propertyId) private {
        uint256[] storage previousIds = _propertyIdsByOwner[from];
        uint256 index = _propertyOwnerIndex[propertyId];
        uint256 lastPropertyId = previousIds[previousIds.length - 1];
        previousIds[index] = lastPropertyId;
        _propertyOwnerIndex[lastPropertyId] = index;
        previousIds.pop();

        uint256[] storage nextIds = _propertyIdsByOwner[to];
        _propertyOwnerIndex[propertyId] = nextIds.length;
        nextIds.push(propertyId);
    }

    function _getProperties(uint256 offset, uint256 limit)
        private
        view
        returns (Property[] memory result)
    {
        uint256 count = _propertyCount;
        if (offset >= count || limit == 0) return new Property[](0);
        if (limit > count - offset) limit = count - offset;
        result = new Property[](limit);
        for (uint256 i; i < limit; ++i) result[i] = _properties[offset + i + 1];
    }

    function _getRequests(uint256[] storage ids)
        private
        view
        returns (RentalRequest[] memory result)
    {
        result = new RentalRequest[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            RentalRequest storage request = _rentalRequests[ids[i]];
            result[i] = request;
            result[i].status = _effectiveRequestStatus(request);
        }
    }

    function _getAgreements(uint256[] storage ids)
        private
        view
        returns (RentalAgreement[] memory result)
    {
        result = new RentalAgreement[](ids.length);
        for (uint256 i; i < ids.length; ++i) result[i] = _rentalAgreements[ids[i]];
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

    function _requireText(string memory field, string calldata value, uint256 maxBytes)
        private
        pure
    {
        uint256 length = bytes(value).length;
        if (length == 0) revert EmptyField(field);
        if (length > maxBytes) revert FieldTooLong(field, maxBytes);
    }
}
