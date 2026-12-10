import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Wallet, X } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import MetaMask from '../assets/metamask.png';

function MetaMaskLogo() {
  return (
    <img src={MetaMask} className='h-7 w-7' />
  );
}

function OkxLogo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#252525" />
      <rect x="7" y="7" width="5.5" height="5.5" rx="1" fill="#F7F5F0" />
      <rect x="19.5" y="7" width="5.5" height="5.5" rx="1" fill="#F7F5F0" />
      <rect x="13.25" y="13.25" width="5.5" height="5.5" rx="1" fill="#F7F5F0" />
      <rect x="7" y="19.5" width="5.5" height="5.5" rx="1" fill="#F7F5F0" />
      <rect x="19.5" y="19.5" width="5.5" height="5.5" rx="1" fill="#F7F5F0" />
    </svg>
  );
}

export function WalletModal({ isOpen, onClose }) {
  const { discoveredWallets, connectWallet, isConnecting } = useVault();

  const walletOptions = useMemo(() => {
    const win = typeof window !== 'undefined' ? window : {};
    const eth = win.ethereum;
    const ethProviders = Array.isArray(eth?.providers) ? eth.providers : [];

    // Resolve MetaMask provider (EIP-6963 first, then injected fallback)
    const metamaskEip6963 = discoveredWallets.find(
      (d) =>
        d.info?.rdns === 'io.metamask' ||
        d.info?.name?.toLowerCase().includes('metamask')
    );
    const metamaskFallback =
      ethProviders.find((p) => p.isMetaMask && !p.isOkxWallet && !p.isOKExWallet) ||
      (eth?.isMetaMask && !eth?.isOkxWallet && !eth?.isOKExWallet ? eth : null);
    const metamaskProvider = metamaskEip6963?.provider || metamaskFallback;

    // Resolve OKX Wallet provider (EIP-6963 first, then window.okxwallet / injected fallback)
    const okxEip6963 = discoveredWallets.find(
      (d) =>
        d.info?.rdns === 'com.okex.wallet' ||
        d.info?.name?.toLowerCase().includes('okx')
    );
    const okxFallback =
      win.okxwallet ||
      ethProviders.find((p) => p.isOkxWallet || p.isOKExWallet) ||
      (eth?.isOkxWallet || eth?.isOKExWallet ? eth : null);
    const okxProvider = okxEip6963?.provider || okxFallback;

    return [
      {
        id: 'metamask',
        name: 'MetaMask',
        subtitle: 'Browser Extension & Mobile',
        provider: metamaskProvider,
        iconUrl: metamaskEip6963?.info?.icon || null,
        FallbackIcon: MetaMaskLogo,
        installUrl: 'https://metamask.io/download/',
      },
      {
        id: 'okx',
        name: 'OKX Wallet',
        subtitle: 'Multi-Chain Web3 Wallet',
        provider: okxProvider,
        iconUrl: okxEip6963?.info?.icon || null,
        FallbackIcon: OkxLogo,
        installUrl: 'https://chromewebstore.google.com/detail/mcohilncbfahbmgdjkbpemcciiolgcge',
      },
    ];
  }, [discoveredWallets]);

  const handleSelect = async (option) => {
    if (!option.provider) {
      window.open(option.installUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const ok = await connectWallet({ name: option.name, provider: option.provider });
    if (ok) onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#252525]/45 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="vault-card w-full max-w-md rounded-3xl p-6"
          >
            <div className="flex items-center justify-between border-b border-[#252525]/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D9B99B]/45 text-[#B66A45]">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#252525]">Connect Wallet</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#252525]/65 hover:bg-[#EAE5DC] hover:text-[#252525]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              {walletOptions.map((option) => {
                const { FallbackIcon } = option;
                const detected = Boolean(option.provider);
                return (
                  <motion.button
                    key={option.id}
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    disabled={isConnecting}
                    onClick={() => handleSelect(option)}
                    className="flex w-full items-center justify-between rounded-2xl border border-[#252525]/12 bg-[#F7F5F0] px-4 py-3.5 text-left transition-all hover:border-[#B66A45] hover:bg-[#EAE5DC] disabled:opacity-60"
                  >
                    <div className="flex items-center gap-3.5">
                      {option.iconUrl ? (
                        <img
                          src={option.iconUrl}
                          alt={option.name}
                          className="h-8 w-8 rounded-xl"
                        />
                      ) : (
                        <FallbackIcon />
                      )}
                      <div>
                        <p className="font-display text-sm font-bold text-[#252525]">
                          {option.name}
                        </p>
                        <p className="text-[11px] text-[#252525]/60">{option.subtitle}</p>
                      </div>
                    </div>

                    {detected ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/20 bg-emerald-600/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                        Detected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#252525]/15 bg-[#EAE5DC] px-2.5 py-1 text-[11px] font-semibold text-[#252525]/75">
                        Install
                        <ArrowUpRight className="h-3 w-3" />
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
