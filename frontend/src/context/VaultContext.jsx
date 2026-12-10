import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createPublicClient, createWalletClient, custom, formatUnits, http, isAddress, parseAbiItem, parseUnits } from 'viem';
import { sepolia } from 'viem/chains';
import {
  DEFAULT_ASSET_ADDRESS,
  DEFAULT_VAULT_ADDRESS,
  SEPOLIA_CHAIN_ID,
  STABLE_TOKEN_ABI,
  TOKENIZE_VAULT_ABI,
} from '../contracts/tokenizeVaultAbi';
import {
  VIRTUAL_DECIMALS_OFFSET,
  convertToAssets,
  convertToShares,
  formatUnitsDisplay,
} from '../utils/erc4626Math';

const VaultContext = createContext(null);

const CHAIN_LABELS = {
  1: 'Ethereum Mainnet',
  11155111: 'Sepolia Testnet',
  8453: 'Base Mainnet',
  84532: 'Base Sepolia',
  42161: 'Arbitrum One',
  31337: 'Anvil Localhost',
};

const SEPOLIA_PUBLIC_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';

const ASSET_DECIMALS_DEFAULT = 8;
const SHARE_DECIMALS_DEFAULT = ASSET_DECIMALS_DEFAULT + VIRTUAL_DECIMALS_OFFSET; // 11

function decodeContractError(err) {
  const msg = err?.shortMessage || err?.message || 'Transaction failed';
  if (msg.includes('BonusAlreadyClaimed')) return 'BonusAlreadyClaimed(): This wallet has already claimed the STBK test bonus.';
  if (msg.includes('ZeroAddressNotAllowed')) return 'ZeroAddressNotAllowed(): Receiver or owner cannot be the zero address.';
  if (msg.includes('AmountGreaterThanMaxAmount')) return 'AmountGreaterThanMaxAmount(): Requested amount exceeds vault max limit.';
  if (msg.includes('InsufficientShares')) return 'InsufficientShares(): Owner balance or allowance is insufficient.';
  if (msg.includes('InvalidAssetAddress')) return 'InvalidAssetAddress(): Underlying ERC-20 address is invalid.';
  if (msg.includes('ERC20InsufficientAllowance')) return 'ERC20InsufficientAllowance(): Approve STBK spending first.';
  if (msg.includes('ERC20InsufficientBalance')) return 'ERC20InsufficientBalance(): Insufficient token balance.';
  if (msg.includes('SafeERC20FailedOperation')) return 'SafeERC20FailedOperation(): Underlying ERC-20 transfer failed.';
  if (msg.includes('User rejected') || msg.includes('User denied')) return 'Transaction cancelled in wallet.';
  return msg.length > 160 ? `${msg.slice(0, 160)}...` : msg;
}

export function VaultProvider({ children }) {
  // EIP-6963 discovered wallets & wallet state
  const [discoveredWallets, setDiscoveredWallets] = useState([]);
  const [activeProvider, setActiveProvider] = useState(null);
  const [walletName, setWalletName] = useState('');
  const [account, setAccount] = useState('');
  const [chainId, setChainId] = useState(SEPOLIA_CHAIN_ID);
  const [isConnecting, setIsConnecting] = useState(false);

  // Deployed Sepolia contract addresses
  const vaultAddress = DEFAULT_VAULT_ADDRESS;
  const [assetAddress, setAssetAddress] = useState(DEFAULT_ASSET_ADDRESS);

  // Vault metadata & on-chain state
  const [vaultMeta, setVaultMeta] = useState({
    name: 'FomoBlock',
    symbol: 'FBCK',
    decimals: SHARE_DECIMALS_DEFAULT,
    assetName: 'StableToken',
    assetSymbol: 'STBK',
    assetDecimals: ASSET_DECIMALS_DEFAULT,
  });

  const [liveState, setLiveState] = useState({
    totalAssets: 0n,
    totalSupply: 0n,
    userAssets: 0n,
    userShares: 0n,
    allowance: 0n,
    maxDeposit: 2n ** 128n - 1n,
    maxMint: 2n ** 128n - 1n,
    maxWithdraw: 0n,
    maxRedeem: 0n,
    bonusClaimed: false,
  });

  const [txHistory, setTxHistory] = useState([]);
  const [rateSeries, setRateSeries] = useState([
    { label: 'Init', rate: 1.0, tvl: 0 },
    { label: 'Current', rate: 1.0, tvl: 0 },
  ]);
  const [pendingAction, setPendingAction] = useState('');
  const [isSyncingLive, setIsSyncingLive] = useState(false);
  const [toasts, setToasts] = useState([]);

  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // EIP-6963 Wallet Discovery
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const providers = new Map();

    const onAnnouncement = (event) => {
      const detail = event.detail;
      if (!detail?.info?.uuid || !detail?.provider) return;
      providers.set(detail.info.uuid, detail);
      setDiscoveredWallets(Array.from(providers.values()));
    };

    window.addEventListener('eip6963:announcement', onAnnouncement);
    window.dispatchEvent(new Event('eip6963:requestProvider'));

    return () => {
      window.removeEventListener('eip6963:announcement', onAnnouncement);
    };
  }, []);

  // Listen to active EIP-1193 provider changes
  useEffect(() => {
    if (!activeProvider?.on) return;
    const handleAccountsChanged = (accounts) => {
      setAccount(accounts?.[0] || '');
    };
    const handleChainChanged = (hexChainId) => {
      setChainId(parseInt(hexChainId, 16));
    };
    activeProvider.on('accountsChanged', handleAccountsChanged);
    activeProvider.on('chainChanged', handleChainChanged);
    return () => {
      activeProvider.removeListener?.('accountsChanged', handleAccountsChanged);
      activeProvider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [activeProvider]);

  const getReadClient = useCallback(() => {
    if (activeProvider && chainId === SEPOLIA_CHAIN_ID) {
      return createPublicClient({ chain: sepolia, transport: custom(activeProvider) });
    }
    if (activeProvider && vaultAddress !== DEFAULT_VAULT_ADDRESS) {
      return createPublicClient({ transport: custom(activeProvider) });
    }
    return createPublicClient({ chain: sepolia, transport: http(SEPOLIA_PUBLIC_RPC) });
  }, [activeProvider, chainId, vaultAddress]);

  const switchToSepolia = useCallback(async () => {
    if (!activeProvider) return false;
    try {
      await activeProvider.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xaa36a7' }],
      });
      setChainId(SEPOLIA_CHAIN_ID);
      return true;
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Network Switch Failed',
        description: decodeContractError(err),
      });
      return false;
    }
  }, [activeProvider, pushToast]);

  const connectWallet = useCallback(async (walletSelection = null) => {
    const provider =
      walletSelection?.provider ||
      (typeof window !== 'undefined' ? window.ethereum : null);
    const selectedName =
      walletSelection?.info?.name || walletSelection?.name || 'Browser Wallet';

    if (!provider) {
      pushToast({
        type: 'error',
        title: `${selectedName} Not Detected`,
        description: `Please install the ${selectedName} browser extension to connect on Sepolia.`,
      });
      return false;
    }

    setIsConnecting(true);
    try {
      const accounts = await provider.request({ method: 'eth_requestAccounts' });
      const hexChain = await provider.request({ method: 'eth_chainId' });
      const parsedChain = parseInt(hexChain, 16);
      setActiveProvider(provider);
      setWalletName(selectedName);
      setAccount(accounts?.[0] || '');
      setChainId(parsedChain);
      pushToast({
        type: 'success',
        title: 'Wallet Connected',
        description: `Connected via ${selectedName}`,
      });
      return true;
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Connection Failed',
        description: decodeContractError(err),
      });
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, [pushToast]);

  const disconnectWallet = useCallback(() => {
    setAccount('');
    setActiveProvider(null);
    setWalletName('');
  }, []);

  const refreshLiveVault = useCallback(async (overrideAddress) => {
    const targetVault = overrideAddress ?? vaultAddress;
    if (!isAddress(targetVault)) return;

    setIsSyncingLive(true);
    try {
      const publicClient = getReadClient();
      const [name, symbol, decimals, totalAssets, totalSupply, assetAddr] = await Promise.all([
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'name' }),
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'symbol' }),
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'decimals' }),
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'totalAssets' }),
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'totalSupply' }),
        publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'asset' }),
      ]);

      setAssetAddress(assetAddr);

      const [assetName, assetSymbol, assetDecimals] = await Promise.all([
        publicClient.readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'name' }),
        publicClient.readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'symbol' }),
        publicClient.readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'decimals' }),
      ]);

      const nextMeta = {
        name,
        symbol,
        decimals: Number(decimals),
        assetName,
        assetSymbol,
        assetDecimals: Number(assetDecimals),
      };
      setVaultMeta(nextMeta);

      const offset = Math.max(0, nextMeta.decimals - nextMeta.assetDecimals);
      const oneShare = 10n ** BigInt(nextMeta.decimals);
      const assetsPerShare = convertToAssets(oneShare, totalAssets, totalSupply, offset, 'floor');
      const currentRate = Number(formatUnits(assetsPerShare, nextMeta.assetDecimals));
      const currentTvl = Number(formatUnits(totalAssets, nextMeta.assetDecimals));

      setRateSeries((prev) => {
        const last = prev[prev.length - 1];
        if (prev.length === 2 && prev[0].label === 'Init' && last.tvl === 0) {
          return [
            { label: 'Deploy', rate: 1.0, tvl: 0 },
            { label: 'Live', rate: currentRate, tvl: currentTvl },
          ];
        }
        return [
          ...prev.slice(-8),
          { label: new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }), rate: currentRate, tvl: currentTvl },
        ];
      });

      if (isAddress(account)) {
        const [userAssets, userShares, allowance, maxDeposit, maxMint, maxWithdraw, maxRedeem, bonusClaimed] =
          await Promise.all([
            publicClient.readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'balanceOf', args: [account] }),
            publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'balanceOf', args: [account] }),
            publicClient.readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'allowance', args: [account, targetVault] }),
            publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'maxDeposit', args: [account] }),
            publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'maxMint', args: [account] }),
            publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'maxWithdraw', args: [account] }),
            publicClient.readContract({ address: targetVault, abi: TOKENIZE_VAULT_ABI, functionName: 'maxRedeem', args: [account] }),
            publicClient
              .readContract({ address: assetAddr, abi: STABLE_TOKEN_ABI, functionName: 'bonusClaimed', args: [account] })
              .catch(() => false),
          ]);

        setLiveState({
          totalAssets,
          totalSupply,
          userAssets,
          userShares,
          allowance,
          maxDeposit,
          maxMint,
          maxWithdraw,
          maxRedeem,
          bonusClaimed: Boolean(bonusClaimed),
        });
      } else {
        setLiveState((prev) => ({
          ...prev,
          totalAssets,
          totalSupply,
          userAssets: 0n,
          userShares: 0n,
          allowance: 0n,
          maxWithdraw: 0n,
          maxRedeem: 0n,
          bonusClaimed: false,
        }));
      }

      // Fetch recent Deposit & Withdraw events from deployed vault
      try {
        const blockNum = await publicClient.getBlockNumber();
        const fromBlock = blockNum > 45_000n ? blockNum - 45_000n : 0n;
        const [depositLogs, withdrawLogs] = await Promise.all([
          publicClient.getLogs({
            address: targetVault,
            event: parseAbiItem('event Deposit(address indexed sender, address indexed owner, uint256 assets, uint256 shares)'),
            fromBlock,
            toBlock: blockNum,
          }),
          publicClient.getLogs({
            address: targetVault,
            event: parseAbiItem('event Withdraw(address indexed sender, address indexed receiver, address indexed owner, uint256 assets, uint256 shares)'),
            fromBlock,
            toBlock: blockNum,
          }),
        ]);

        const combined = [
          ...depositLogs.map((l) => ({
            id: `${l.transactionHash}-${l.logIndex}`,
            blockNumber: l.blockNumber,
            type: 'Deposit',
            assets: Number(formatUnits(l.args.assets || 0n, nextMeta.assetDecimals)),
            shares: Number(formatUnits(l.args.shares || 0n, nextMeta.decimals)),
            sharePrice: currentRate,
            actor: `${l.args.sender.slice(0, 6)}...${l.args.sender.slice(-4)}`,
            time: `Block #${l.blockNumber.toString()}`,
            txHash: `${l.transactionHash.slice(0, 6)}...${l.transactionHash.slice(-4)}`,
            fullTxHash: l.transactionHash,
          })),
          ...withdrawLogs.map((l) => ({
            id: `${l.transactionHash}-${l.logIndex}`,
            blockNumber: l.blockNumber,
            type: 'Withdraw',
            assets: Number(formatUnits(l.args.assets || 0n, nextMeta.assetDecimals)),
            shares: Number(formatUnits(l.args.shares || 0n, nextMeta.decimals)),
            sharePrice: currentRate,
            actor: `${l.args.sender.slice(0, 6)}...${l.args.sender.slice(-4)}`,
            time: `Block #${l.blockNumber.toString()}`,
            txHash: `${l.transactionHash.slice(0, 6)}...${l.transactionHash.slice(-4)}`,
            fullTxHash: l.transactionHash,
          })),
        ]
          .sort((a, b) => Number(b.blockNumber - a.blockNumber))
          .slice(0, 12);

        setTxHistory(combined);
      } catch {
        // Ignore RPC log-range limitations silently
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Contract Read Error',
        description: decodeContractError(err),
      });
    } finally {
      setIsSyncingLive(false);
    }
  }, [vaultAddress, account, getReadClient, pushToast]);

  useEffect(() => {
    if (isAddress(vaultAddress)) {
      refreshLiveVault(vaultAddress);
    }
  }, [activeProvider, vaultAddress, account, chainId, refreshLiveVault]);

  const decimalsOffset = Math.max(0, vaultMeta.decimals - vaultMeta.assetDecimals);

  const sharePriceFloat = useMemo(() => {
    const oneShare = 10n ** BigInt(vaultMeta.decimals);
    const assetsPerShare = convertToAssets(
      oneShare,
      liveState.totalAssets,
      liveState.totalSupply,
      decimalsOffset,
      'floor'
    );
    return Number(formatUnits(assetsPerShare, vaultMeta.assetDecimals));
  }, [vaultMeta.decimals, vaultMeta.assetDecimals, liveState.totalAssets, liveState.totalSupply, decimalsOffset]);

  const userPositionAssets = useMemo(() => {
    return convertToAssets(
      liveState.userShares,
      liveState.totalAssets,
      liveState.totalSupply,
      decimalsOffset,
      'floor'
    );
  }, [liveState.userShares, liveState.totalAssets, liveState.totalSupply, decimalsOffset]);

  const previewOperation = useCallback((op, rawAmount) => {
    if (!rawAmount || rawAmount <= 0n) return 0n;
    const { totalAssets, totalSupply } = liveState;
    switch (op) {
      case 'deposit':
        return convertToShares(rawAmount, totalAssets, totalSupply, decimalsOffset, 'floor');
      case 'mint':
        return convertToAssets(rawAmount, totalAssets, totalSupply, decimalsOffset, 'ceil');
      case 'withdraw':
        return convertToShares(rawAmount, totalAssets, totalSupply, decimalsOffset, 'ceil');
      case 'redeem':
        return convertToAssets(rawAmount, totalAssets, totalSupply, decimalsOffset, 'floor');
      default:
        return 0n;
    }
  }, [liveState, decimalsOffset]);

  const approveAsset = useCallback(async (amount) => {
    if (!activeProvider || !isAddress(account) || !isAddress(vaultAddress) || !isAddress(assetAddress)) {
      pushToast({ type: 'error', title: 'Setup Incomplete', description: 'Connect your wallet on Sepolia first.' });
      return false;
    }

    setPendingAction('approve');
    try {
      const publicClient = createPublicClient({ transport: custom(activeProvider) });
      const walletClient = createWalletClient({ account, transport: custom(activeProvider) });
      const hash = await walletClient.writeContract({
        address: assetAddress,
        abi: STABLE_TOKEN_ABI,
        functionName: 'approve',
        args: [vaultAddress, amount],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await refreshLiveVault();
      pushToast({
        type: 'success',
        title: `${vaultMeta.assetSymbol} Approved`,
        description: `Approved ${formatUnitsDisplay(amount, vaultMeta.assetDecimals)} ${vaultMeta.assetSymbol} (${hash.slice(0, 12)}...).`,
      });
      return true;
    } catch (err) {
      pushToast({ type: 'error', title: 'Approval Failed', description: decodeContractError(err) });
      return false;
    } finally {
      setPendingAction('');
    }
  }, [activeProvider, account, vaultAddress, assetAddress, vaultMeta.assetSymbol, vaultMeta.assetDecimals, refreshLiveVault, pushToast]);

  const claimLiveBonus = useCallback(async (wholeAmount = 1_000) => {
    if (!activeProvider || !isAddress(account) || !isAddress(assetAddress)) {
      pushToast({ type: 'error', title: 'Wallet Required', description: 'Connect your wallet on Sepolia to claim STBK.' });
      return false;
    }

    setPendingAction('faucet');
    try {
      const publicClient = createPublicClient({ transport: custom(activeProvider) });
      const walletClient = createWalletClient({ account, transport: custom(activeProvider) });
      const amount = parseUnits(String(wholeAmount), vaultMeta.assetDecimals);
      const hash = await walletClient.writeContract({
        address: assetAddress,
        abi: STABLE_TOKEN_ABI,
        functionName: 'mint',
        args: [account, amount],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await refreshLiveVault();
      pushToast({
        type: 'success',
        title: `${wholeAmount.toLocaleString()} ${vaultMeta.assetSymbol} Minted`,
        description: `Tx ${hash.slice(0, 12)}... confirmed on Sepolia.`,
      });
      return true;
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Bonus Claim Failed',
        description: decodeContractError(err),
      });
      return false;
    } finally {
      setPendingAction('');
    }
  }, [activeProvider, account, assetAddress, vaultMeta.assetDecimals, vaultMeta.assetSymbol, refreshLiveVault, pushToast]);

  const executeVaultOp = useCallback(async (op, amount, receiverInput, ownerInput) => {
    if (!amount || amount <= 0n) return false;

    if (!activeProvider || !isAddress(account) || !isAddress(vaultAddress)) {
      pushToast({ type: 'error', title: 'Wallet Required', description: 'Connect your wallet to transact on Sepolia.' });
      return false;
    }

    const receiver = isAddress(receiverInput) ? receiverInput : account;
    const owner = isAddress(ownerInput) ? ownerInput : account;

    setPendingAction(op);
    try {
      const publicClient = createPublicClient({ transport: custom(activeProvider) });
      const walletClient = createWalletClient({ account, transport: custom(activeProvider) });

      const args = (op === 'deposit' || op === 'mint')
        ? [amount, receiver]
        : [amount, receiver, owner];

      const hash = await walletClient.writeContract({
        address: vaultAddress,
        abi: TOKENIZE_VAULT_ABI,
        functionName: op,
        args,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      await refreshLiveVault();
      pushToast({
        type: 'success',
        title: `${op.toUpperCase()} Confirmed`,
        description: `Tx ${hash.slice(0, 12)}... finalized on Sepolia.`,
      });
      return true;
    } catch (err) {
      pushToast({
        type: 'error',
        title: `${op.toUpperCase()} Reverted`,
        description: decodeContractError(err),
      });
      return false;
    } finally {
      setPendingAction('');
    }
  }, [account, activeProvider, vaultAddress, refreshLiveVault, pushToast]);

  const value = {
    discoveredWallets,
    walletName,
    account,
    chainId,
    chainLabel: CHAIN_LABELS[chainId] || `Chain #${chainId}`,
    isConnecting,
    connectWallet,
    disconnectWallet,
    switchToSepolia,
    vaultAddress,
    assetAddress,
    refreshLiveVault,
    isSyncingLive,
    activeState: liveState,
    activeMeta: vaultMeta,
    decimalsOffset,
    sharePriceFloat,
    userPositionAssets,
    previewOperation,
    approveAsset,
    claimLiveBonus,
    executeVaultOp,
    pendingAction,
    txHistory,
    rateSeries,
    toasts,
    dismissToast,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
