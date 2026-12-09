// SPDX-License-Identifier: MIT
pragma solidity ^0.8.4;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract StableToken is ERC20 {
    error BonusAlreadyClaimed();

    mapping(address => bool) public bonusClaimed;

    constructor() ERC20("StableToken", "STBK") {}

    function mint(address account, uint256 value) external {
        if (bonusClaimed[msg.sender]) {
            revert BonusAlreadyClaimed();
        }
        _mint(account, value);
        bonusClaimed[msg.sender] = true;
    }

    function decimals() public pure override returns (uint8) {
        return 8;
    }
}

