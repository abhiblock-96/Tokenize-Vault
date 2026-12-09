//SPDX-License-Identifier: MIT
pragma solidity ^0.8.4;

import {Script} from "forge-std/Script.sol";
import {TokenizeVault} from "src/TokenizeVault.sol";
import {MockAsset} from "test/mock/MockAsset.sol";

contract DeployTokenizeVault is Script{
    TokenizeVault private vault;
    MockAsset private usdt;

    function run()public returns(TokenizeVault){
        vm.startBroadcast();
        usdt = new MockAsset();
        vault = new TokenizeVault(address(usdt));
        vm.stopBroadcast();
        return vault;
    }
}