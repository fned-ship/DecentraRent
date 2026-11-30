// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC721Receiver} from "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";

interface IDecentraRentForAdversary {
    struct PropertyInput {
        string title;
        string location;
        uint256 monthlyRent;
        bytes32 metadataHash;
        string metadataURI;
    }

    function registerProperty(PropertyInput calldata input) external returns (uint256);
    function acceptRentalRequest(uint256 requestId) external returns (uint256);
    function withdraw() external;
}

/// @dev Test-only wallet that can reject ETH or attempt a recursive withdrawal.
contract AdversarialReceiver is IERC721Receiver {
    IDecentraRentForAdversary private immutable _decentraRent;

    bool public attemptReentry;
    bool public rejectTransfers;
    bool public reentrySucceeded;
    uint256 public receiveCount;

    constructor(address decentrarent_) {
        _decentraRent = IDecentraRentForAdversary(decentrarent_);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return IERC721Receiver.onERC721Received.selector;
    }

    function registerProperty(IDecentraRentForAdversary.PropertyInput calldata input)
        external
        returns (uint256)
    {
        return _decentraRent.registerProperty(input);
    }

    function acceptRentalRequest(uint256 requestId) external returns (uint256) {
        return _decentraRent.acceptRentalRequest(requestId);
    }

    function withdrawCredit() external {
        _decentraRent.withdraw();
    }

    function configure(bool attemptReentry_, bool rejectTransfers_) external {
        attemptReentry = attemptReentry_;
        rejectTransfers = rejectTransfers_;
        reentrySucceeded = false;
    }

    receive() external payable {
        ++receiveCount;
        if (attemptReentry) {
            try _decentraRent.withdraw() {
                reentrySucceeded = true;
            } catch {
                // The expected ReentrancyGuard revert is caught so the outer withdrawal can finish.
            }
        }
        if (rejectTransfers) revert("receiver rejects ETH");
    }
}
