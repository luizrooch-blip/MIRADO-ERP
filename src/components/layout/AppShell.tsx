import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Sidebar } from '../Sidebar';
import { Header } from '../Header';
import { MobileBottomNav } from '../MobileBottomNav';
import { ToastContainer } from '../Toast';

export interface AppShellProps {
  currentView: string;
  onViewChange: (view: string, params?: Record<string, any>) => void;
  onQuickAction?: (actionType: 'order' | 'client' | 'product' | 'quote') => void;
  sidebarOpen: boolean;
  onSidebarToggle: () => void;
  onSidebarClose: () => void;
  isFirstSetup?: boolean;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentView,
  onViewChange,
  onQuickAction,
  sidebarOpen,
  onSidebarToggle,
  onSidebarClose,
  isFirstSetup = false,
  children,
}) => {
  const [sidebarPinned, setSidebarPinned] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    const handleMouseMove = (e: MouseEvent) => {
      const cards = document.querySelectorAll<HTMLElement>('.flashlight-card');
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
      });
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg)] flex relative overflow-x-clip transition-colors">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0 print:hidden bg-mesh-atelier opacity-75"
      />

      <Sidebar
        currentView={currentView}
        onViewChange={onViewChange}
        isOpen={sidebarOpen}
        onClose={onSidebarClose}
        isPinned={sidebarPinned}
        onTogglePin={() => setSidebarPinned((prev) => !prev)}
      />

      <div
        className={`flex-1 flex flex-col min-h-screen min-w-0 relative z-10 transition-[padding] duration-200 print:pl-0 ${
          sidebarPinned ? 'lg:pl-60' : 'lg:pl-16'
        }`}
      >
        <Header
          onMenuToggle={onSidebarToggle}
          currentView={currentView}
          onViewChange={onViewChange}
          onQuickAction={onQuickAction}
        />

        <motion.main
          key={currentView}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="px-3.5 sm:px-5 md:px-6 py-4 sm:py-5 max-w-[1440px] w-full mx-auto flex-1 pb-24 lg:pb-10 print:p-0 print:max-w-none"
        >
          {children}
        </motion.main>
      </div>

      {!isFirstSetup && (
        <MobileBottomNav
          currentView={currentView}
          onViewChange={onViewChange}
          onQuickAction={onQuickAction}
        />
      )}

      <ToastContainer />
    </div>
  );
};
