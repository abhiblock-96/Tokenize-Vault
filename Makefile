include .env

size:; forge build --sizes

deploy:; forge script script/DeployTokenizeVault.s.sol --rpc-url $(SEPOLIA_RPC_URL) --account newtest --broadcast --verify --etherscan-api-key $(ETHERSCAN_API_KEY)

unit:; forge test --mp test/unit/UnitTest.t.sol

fuzz:; forge test --mp test/fuzz/FuzzTest.t.sol