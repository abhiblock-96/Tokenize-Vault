import React, { useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { VaultProvider } from './context/VaultContext';
import Navbar from './components/Navbar';
import ToastStack from './components/ToastStack';
import { WalletModal } from './components/Modals';

export default function App() {
  const [walletModalOpen, setWalletModalOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <VaultProvider>
        <div className="min-h-screen bg-[#F7F5F0] text-[#252525]">
          <Navbar onOpenWalletModal={() => setWalletModalOpen(true)} />

          <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          </main>

          <WalletModal isOpen={walletModalOpen} onClose={() => setWalletModalOpen(false)} />
          <ToastStack />
        </div>
      </VaultProvider>
    </MotionConfig>
  );
}
