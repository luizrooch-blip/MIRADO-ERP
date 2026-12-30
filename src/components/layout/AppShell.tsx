import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Sidebar } from '../Sidebar';
import { Header } from '../Header';
import { MobileBottomNav } from '../MobileBottomNav';
import { ToastContainer } from '../Toast';
import { MiradoSpriteSheet } from '../ui/AnimatedIcons';

export interface AppShellProps {
  currentView: string;
  onViewChange: (view: string, params?: Record<string, any>) => void;
  onQuickAction?: (actionType: 'order' | 'client' | 'product' | 'quote') => void;
  sidebarOpen: boolean;
  onSidebarToggle: () => void;
  onSidebarClose: () => void;
  isFirstSetup?: boolean;
  topBanner?: React.ReactNode;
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
  topBanner,
  children,
}) => {
  const [sidebarPinned, setSidebarPinned] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    let rafId = 0;
    let lastX = 0;
    let lastY = 0;

    const updateCards = () => {
      rafId = 0;
      const cards = document.querySelectorAll<HTMLElement>('.flashlight-card');
      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        // Only update cards near the viewport for smooth 60fps
        if (rect.bottom < -120 || rect.top > window.innerHeight + 120) return;
        card.style.setProperty('--mouse-x', `${lastX - rect.left}px`);
        card.style.setProperty('--mouse-y', `${lastY - rect.top}px`);
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (!rafId) {
        rafId = requestAnimationFrame(updateCards);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg)] flex relative overflow-x-clip transition-colors">
      <MiradoSpriteSheet />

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

        {topBanner}

        <motion.main
          key={currentView}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="px-4 sm:px-6 lg:px-8 py-5 sm:py-6 max-w-[1480px] w-full mx-auto flex-1 pb-24 lg:pb-6 print:p-0 print:max-w-none"
        >
          {children}
        </motion.main>

        <footer className="hidden lg:flex items-center justify-between gap-4 px-8 py-3.5 border-t border-[var(--border-subtle)] text-[11px] text-[var(--fg-subtle)] print:hidden">
          <span>© {new Date().getFullYear()} MIRADO — ERP &amp; Ateliê Católico</span>
          <div className="flex items-center gap-4">
            <a
              href="/privacidade"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--fg)] transition-colors"
            >
              Política de Privacidade
            </a>
            <a
              href="/termos"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--fg)] transition-colors"
            >
              Termos de Uso
            </a>
          </div>
        </footer>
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
