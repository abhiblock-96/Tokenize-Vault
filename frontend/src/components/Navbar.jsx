import React from 'react';
import { motion } from 'framer-motion';
import { Wallet, ShieldCheck, Radio, LogOut } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import { DEFAULT_VAULT_ADDRESS, SEPOLIA_CHAIN_ID } from '../contracts/tokenizeVaultAbi';
import { shortenAddress } from '../utils/erc4626Math';

export default function Navbar({ onOpenWalletModal }) {
  const {
    account,
    chainId,
    chainLabel,
    walletName,
    disconnectWallet,
    switchToSepolia,
    vaultAddress,
  } = useVault();

  const wrongChain =
    Boolean(account) &&
    vaultAddress?.toLowerCase() === DEFAULT_VAULT_ADDRESS.toLowerCase() &&
    chainId !== SEPOLIA_CHAIN_ID;

  return (
    <header className="sticky top-0 z-40 border-b border-[#252525]/10 bg-[#F7F5F0]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <a href="#top" className="group flex items-center gap-3">
          <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[#B66A45]/30 bg-gradient-to-br from-[#FFFDF9] via-[#F7F5F0] to-[#EAE5DC] shadow-[0_8px_20px_-8px_rgba(182,106,69,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] transition-all duration-300 group-hover:scale-105 group-hover:border-[#B66A45]/60 group-hover:shadow-[0_12px_26px_-8px_rgba(182,106,69,0.38)]">
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="vaultiumCopper" x1="5" y1="4" x2="27" y2="28" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#D9B99B" />
                  <stop offset="55%" stopColor="#B66A45" />
                  <stop offset="100%" stopColor="#8C4B2C" />
                </linearGradient>
              </defs>
              {/* Outer chamfered vault shield */}
              <path
                d="M16 3.5L26.8 9.2V18.8C26.8 23.4 21.8 27.1 16 28.8C10.2 27.1 5.2 23.4 5.2 18.8V9.2L16 3.5Z"
                stroke="url(#vaultiumCopper)"
                strokeWidth="1.65"
                strokeLinejoin="round"
                fill="#D9B99B"
                fillOpacity="0.28"
              />
              {/* Architectural "V" vault wings */}
              <path
                d="M9.6 11L16 22.8L22.4 11"
                stroke="#252525"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Precision inner copper chevron */}
              <path
                d="M12.6 11.4L16 17.5L19.4 11.4"
                stroke="url(#vaultiumCopper)"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Floating keystone spark */}
              <path d="M16 6.8L17.9 9.1L16 11.4L14.1 9.1L16 6.8Z" fill="#B66A45" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-[#252525]">
                Vault<span className="text-[#B66A45]">ium</span>
              </span>
            </div>
            <p className="hidden items-center gap-1.5 text-[11px] text-[#252525]/60 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              <span>Yield &amp; Security Vault</span>
            </p>
          </div>
        </a>

        {/* Navigation Links */}
        <nav className="hidden items-center gap-6 text-sm font-medium text-[#252525]/70 lg:flex">
          <a href="#terminal" className="transition-colors hover:text-[#B66A45]">
            Vault Terminal
          </a>
          <a href="#defense-lab" className="transition-colors hover:text-[#B66A45]">
            Inflation Defense
          </a>
          <a href="#inspector" className="transition-colors hover:text-[#B66A45]">
            Contract Spec
          </a>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {/* Deployed Network Indicator */}
          <div className="hidden items-center gap-1.5 rounded-xl border border-[#252525]/12 bg-[#EAE5DC] px-3 py-1.5 text-xs font-semibold text-[#252525] sm:flex">
            <Radio className="h-3.5 w-3.5 text-emerald-700" />
            <span>{chainLabel}</span>
          </div>

          {/* Wallet Connect */}
          {account ? (
            <div className="flex items-center gap-1.5 rounded-xl border border-[#B66A45]/40 bg-[#EAE5DC] py-1 pl-3 pr-1.5">
              <div className="flex flex-col text-right leading-tight">
                <span className="font-mono-num text-xs font-semibold text-[#252525]">
                  {shortenAddress(account)}
                </span>
                <span className="text-[10px] text-[#252525]/65">
                  {walletName ? `${walletName} · ` : ''}{chainLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={disconnectWallet}
                title="Disconnect wallet"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#252525]/70 transition-colors hover:bg-[#D9B99B]/50 hover:text-[#252525]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onOpenWalletModal}
              className="primary-glow-btn flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-[#F7F5F0] transition-all"
            >
              <Wallet className="h-3.5 w-3.5 text-[#D9B99B]" />
              <span>Connect Wallet</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Wrong network banner */}
      {wrongChain && (
        <div className="border-t border-[#B66A45]/25 bg-[#D9B99B]/35 px-4 py-2 text-center text-xs text-[#252525]">
          <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5 text-[#B66A45]" />
          Connected to <strong>{chainLabel}</strong>, but the Vaultium is on{' '}
          <strong>Sepolia</strong>.{' '}
          <button
            type="button"
            onClick={switchToSepolia}
            className="font-semibold text-[#252525] underline decoration-[#B66A45] underline-offset-4 hover:text-[#B66A45]"
          >
            Switch to Sepolia
          </button>
        </div>
      )}
    </header>
  );
}
