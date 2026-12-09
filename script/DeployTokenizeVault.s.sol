//SPDX-License-Identifier: MIT
pragma solidity ^0.8.4;

import {Script} from "forge-std/Script.sol";
import {TokenizeVault} from "src/TokenizeVault.sol";
import {StableToken} from "src/StableToken.sol";

contract DeployTokenizeVault is Script {
    TokenizeVault private vault;
    StableToken private stbk;

    function run() public returns (TokenizeVault) {
        vm.startBroadcast();
        stbk = new StableToken();
        vault = new TokenizeVault(address(stbk));
        vm.stopBroadcast();
        return vault;
    }
}
