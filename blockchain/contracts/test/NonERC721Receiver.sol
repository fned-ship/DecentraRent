// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {DecentraRent} from "../DecentraRent.sol";

/// @dev Calls property registration from a contract that deliberately does not accept ERC-721s.
contract NonERC721Receiver {
    DecentraRent private immutable _decentraRent;

    constructor(DecentraRent decentraRent_) {
        _decentraRent = decentraRent_;
    }

    function register(DecentraRent.PropertyInput calldata input) external {
        _decentraRent.registerProperty(input);
    }
}
