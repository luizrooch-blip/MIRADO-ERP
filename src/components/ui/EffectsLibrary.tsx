'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

/* --------------------------------------------------------------------------
   1. KineticLoader — 10 SVG/CSS Loading States (from KINETIC v2.0 Section 3)
   -------------------------------------------------------------------------- */
export type KineticLoaderVariant =
  | 'spinner'
  | 'dots'
  | 'radar'
  | 'bars'
  | 'ring'
  | 'infinity'
  | 'hourglass'
  | 'typing'
  | 'upload'
  | 'percent';

export interface KineticLoaderProps {
  variant?: KineticLoaderVariant;
  size?: number;
  className?: string;
  colorClass?: string;
}

export const KineticLoader: React.FC<KineticLoaderProps> = ({
  variant = 'ring',
  size = 32,
  className,
  colorClass = 'text-[var(--primary)]',
}) => {
  switch (variant) {
    case 'spinner':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={cn('animate-spin shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeDasharray="100"
            strokeDashoffset="62"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'dots':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={cn('shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <circle cx="10" cy="20" r="3" fill="currentColor">
            <animate attributeName="cy" values="20;14;20" dur="0.6s" repeatCount="indefinite" />
          </circle>
          <circle cx="20" cy="20" r="3" fill="currentColor">
            <animate attributeName="cy" values="20;14;20" dur="0.6s" begin="0.12s" repeatCount="indefinite" />
          </circle>
          <circle cx="30" cy="20" r="3" fill="currentColor">
            <animate attributeName="cy" values="20;14;20" dur="0.6s" begin="0.24s" repeatCount="indefinite" />
          </circle>
        </svg>
      );

    case 'radar':
      return (
        <div
          className={cn('relative inline-flex items-center justify-center shrink-0', className)}
          style={{ width: size, height: size }}
          aria-hidden="true"
        >
          <span className="absolute w-2.5 h-2.5 rounded-full bg-[var(--primary)] z-10 mirado-glow-primary" />
          <span className="absolute inset-0 rounded-full border border-[var(--primary)] opacity-0 kinetic-radar-ring" />
          <span
            className="absolute inset-0 rounded-full border border-[var(--primary)] opacity-0 kinetic-radar-ring"
            style={{ animationDelay: '0.65s' }}
          />
        </div>
      );

    case 'bars':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={cn('stroke-current shrink-0', colorClass, className)}
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="12" y1="15" x2="12" y2="25">
            <animate attributeName="y1" values="15;9;15" dur="0.65s" repeatCount="indefinite" />
            <animate attributeName="y2" values="25;31;25" dur="0.65s" repeatCount="indefinite" />
          </line>
          <line x1="20" y1="15" x2="20" y2="25">
            <animate attributeName="y1" values="15;9;15" dur="0.65s" begin="0.12s" repeatCount="indefinite" />
            <animate attributeName="y2" values="25;31;25" dur="0.65s" begin="0.12s" repeatCount="indefinite" />
          </line>
          <line x1="28" y1="15" x2="28" y2="25">
            <animate attributeName="y1" values="15;9;15" dur="0.65s" begin="0.24s" repeatCount="indefinite" />
            <animate attributeName="y2" values="25;31;25" dur="0.65s" begin="0.24s" repeatCount="indefinite" />
          </line>
        </svg>
      );

    case 'infinity':
      return (
        <svg
          width={Math.round(size * 1.6)}
          height={size}
          viewBox="0 0 60 30"
          className={cn('shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <path
            d="M15,15 C15,5 25,5 30,15 C35,25 45,25 45,15 C45,5 35,5 30,15 C25,25 15,25 15,15 Z"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="2.5"
          />
          <path
            d="M15,15 C15,5 25,5 30,15 C35,25 45,25 45,15 C45,5 35,5 30,15 C25,25 15,25 15,15 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="kinetic-dash-draw"
          />
        </svg>
      );

    case 'hourglass':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('shrink-0 animate-[spin_2.8s_ease-in-out_infinite]', colorClass, className)}
          aria-hidden="true"
        >
          <path d="M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" />
        </svg>
      );

    case 'typing':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          className={cn('shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <rect x="2" y="6" width="20" height="12" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.5" />
          <circle cx="8" cy="12" r="1.2" fill="currentColor">
            <animate attributeName="opacity" values="0.2;1;0.2" dur="1.4s" repeatCount="indefinite" />
          </circle>
          <circle cx="12" cy="12" r="1.2" fill="currentColor">
            <animate attributeName="opacity" values="0.2;1;0.2" dur="1.4s" begin="0.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="16" cy="12" r="1.2" fill="currentColor">
            <animate attributeName="opacity" values="0.2;1;0.2" dur="1.4s" begin="0.4s" repeatCount="indefinite" />
          </circle>
        </svg>
      );

    case 'upload':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn('shrink-0 overflow-visible', colorClass, className)}
          aria-hidden="true"
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" strokeOpacity="0.35" />
          <g className="kinetic-upload-arrow">
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </g>
        </svg>
      );

    case 'percent':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          className={cn('-rotate-90 shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3.5" />
          <circle
            cx="20"
            cy="20"
            r="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="100"
            strokeDashoffset="25"
          >
            <animate
              attributeName="stroke-dashoffset"
              values="100;18;100"
              dur="2s"
              calcMode="spline"
              keySplines="0.16 1 0.3 1;0.4 0 0.2 1"
              repeatCount="indefinite"
            />
          </circle>
        </svg>
      );

    case 'ring':
    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="25 25 50 50"
          className={cn('animate-[spin_1.9s_linear_infinite] shrink-0', colorClass, className)}
          aria-hidden="true"
        >
          <circle cx="50" cy="50" r="20" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            className="kinetic-ring-dash"
          />
        </svg>
      );
  }
};

/* --------------------------------------------------------------------------
   2. AmbientFogCanvas — Drifting Radial Atmospheric Canvas (NEXUS PRO Sec. 6)
      Respects prefers-reduced-motion & pauses automatically when tab hidden.
   -------------------------------------------------------------------------- */
export interface AmbientFogCanvasProps {
  className?: string;
  opacity?: number;
  baseColor?: string;
}

export const AmbientFogCanvas: React.FC<AmbientFogCanvasProps> = ({
  className,
  opacity = 0.55,
  baseColor = 'rgba(11, 18, 40, 0)',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let paused = false;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = canvas.width = Math.max(1, parent.clientWidth);
      height = canvas.height = Math.max(1, parent.clientHeight);
    };

    resize();

    const blobs = [
      { x: width * 0.25, y: height * 0.25, r: Math.max(width, height) * 0.45, vx: 0.22, vy: 0.14, color: 'rgba(45, 91, 227, 0.22)' },
      { x: width * 0.78, y: height * 0.68, r: Math.max(width, height) * 0.42, vx: -0.18, vy: 0.19, color: 'rgba(109, 91, 227, 0.18)' },
      { x: width * 0.55, y: height * 0.18, r: Math.max(width, height) * 0.34, vx: 0.15, vy: -0.16, color: 'rgba(16, 185, 129, 0.11)' },
    ];

    const render = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);
      if (baseColor) {
        ctx.fillStyle = baseColor;
        ctx.fillRect(0, 0, width, height);
      }

      for (const b of blobs) {
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < -b.r * 0.5 || b.x > width + b.r * 0.5) b.vx *= -1;
        if (b.y < -b.r * 0.5 || b.y > height + b.r * 0.5) b.vy *= -1;

        const gradient = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        gradient.addColorStop(0, b.color);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused) rafId = requestAnimationFrame(render);
    };

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [baseColor]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 w-full h-full', className)}
      style={{ opacity }}
    />
  );
};

/* --------------------------------------------------------------------------
   3. ClipColumnBackdrop — Staggered Column Curtain (from animation-clean)
   -------------------------------------------------------------------------- */
export const ClipColumnBackdrop: React.FC<{
  columns?: number;
  className?: string;
  lineClassName?: string;
}> = ({ columns = 8, className, lineClassName = 'border-white/[0.06]' }) => {
  const [active, setActive] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setActive(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 grid', className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: columns }).map((_, i) => (
        <div
          key={i}
          className={cn(
            'mirado-clip-column h-full w-full border-r last:border-r-0 bg-gradient-to-b from-white/[0.02] to-transparent',
            lineClassName,
            active && 'active'
          )}
          style={{ transitionDelay: `${60 + i * 70}ms` }}
        />
      ))}
    </div>
  );
};

/* --------------------------------------------------------------------------
   4. TextReveal — Clip-Path Staggered Text Entrance (from animation-clean)
   -------------------------------------------------------------------------- */
export interface TextRevealProps {
  text: string;
  className?: string;
  mode?: 'word' | 'char';
  staggerMs?: number;
  delayMs?: number;
}

export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  className,
  mode = 'word',
  staggerMs = 45,
  delayMs = 40,
}) => {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs, text]);

  const tokens = mode === 'char' ? text.split('') : text.split(' ');

  return (
    <span className={cn('inline', className)}>
      {tokens.map((token, idx) => (
        <React.Fragment key={`${token}-${idx}`}>
          <span
            className={cn('mirado-char', revealed && 'revealed')}
            style={{ transitionDelay: `${idx * staggerMs}ms` }}
          >
            {token === ' ' ? '\u00A0' : token}
          </span>
          {mode === 'word' && idx < tokens.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </span>
  );
};

/* --------------------------------------------------------------------------
   5. TiltCard3D — GPU 3D Perspective Parallax (from NEXUS PRO Section 6)
   -------------------------------------------------------------------------- */
export interface TiltCard3DProps {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
}

export const TiltCard3D: React.FC<TiltCard3DProps> = ({
  children,
  className,
  intensity = 7,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(1000px) rotateY(${px * intensity * 2}deg) rotateX(${-py * intensity * 2}deg)`;
  };

  const handleLeave = () => {
    if (ref.current) {
      ref.current.style.transform = 'perspective(1000px) rotateY(0deg) rotateX(0deg)';
    }
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={cn('transition-transform duration-200 ease-out will-change-transform', className)}
      style={{ transformStyle: 'preserve-3d' }}
    >
      {children}
    </div>
  );
};

/* --------------------------------------------------------------------------
   6. BeamButton — Conic-Gradient Traveling Border Wrapper (animation-clean)
   -------------------------------------------------------------------------- */
export interface BeamContainerProps {
  children: React.ReactNode;
  always?: boolean;
  rounded?: 'full' | 'xl' | '2xl';
  className?: string;
}

export const BeamContainer: React.FC<BeamContainerProps> = ({
  children,
  always = false,
  rounded = 'full',
  className,
}) => {
  const roundedClass =
    rounded === 'full' ? 'rounded-full' : rounded === 'xl' ? 'rounded-xl' : 'rounded-2xl';
  return (
    <div className={cn('mirado-beam-container', roundedClass, always && 'mirado-beam-always', className)}>
      <div className="mirado-beam-border" aria-hidden="true" />
      <div className="mirado-beam-inner">{children}</div>
    </div>
  );
};

/* --------------------------------------------------------------------------
   7. CornerBrackets & StatusRibbon (from ONYX UI Sections 4 & 5)
   -------------------------------------------------------------------------- */
export const CornerBrackets: React.FC<{ className?: string; size?: number }> = ({
  className,
  size = 14,
}) => (
  <>
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className={cn(
        'pointer-events-none absolute top-0 left-0 text-[var(--primary)] opacity-70 transition-opacity duration-200 group-hover:opacity-100',
        className
      )}
    >
      <path d="M1 19V1H19" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className={cn(
        'pointer-events-none absolute bottom-0 right-0 text-[var(--border-strong)] transition-colors duration-200 group-hover:text-[var(--primary)]',
        className
      )}
    >
      <path d="M19 1V19H1" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  </>
);

export const StatusRibbon: React.FC<{
  label: string;
  tone?: 'primary' | 'accent' | 'warning' | 'danger';
  className?: string;
}> = ({ label, tone = 'primary', className }) => {
  const toneClass =
    tone === 'accent'
      ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
      : tone === 'warning'
      ? 'bg-amber-500 text-slate-950'
      : tone === 'danger'
      ? 'bg-rose-600 text-white'
      : 'bg-[var(--primary)] text-[var(--primary-foreground)]';

  return (
    <div
      className={cn(
        'pointer-events-none absolute top-3 right-[-34px] rotate-45 text-[11px] font-bold uppercase tracking-[0.14em] px-10 py-1 shadow-sm border-y border-white/20 z-10',
        toneClass,
        className
      )}
    >
      {label}
    </div>
  );
};

/* --------------------------------------------------------------------------
   8. LiveStatusDot — Combined Ping + Radar Live Indicator (animation-clean + KINETIC)
   -------------------------------------------------------------------------- */
export const LiveStatusDot: React.FC<{
  tone?: 'primary' | 'success' | 'warning' | 'danger';
  size?: 'sm' | 'md';
  className?: string;
}> = ({ tone = 'success', size = 'sm', className }) => {
  const colors = {
    primary: 'bg-[var(--primary)]',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
  };
  const dim = size === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2';
  return (
    <span className={cn('relative inline-flex shrink-0', dim, className)} aria-hidden="true">
      <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-65', colors[tone])} />
      <span className={cn('relative inline-flex rounded-full h-full w-full', colors[tone])} />
    </span>
  );
};

/* --------------------------------------------------------------------------
   9. CircularGauge — Glowing SVG Progress Gauge (from ONYX UI Section 5)
   -------------------------------------------------------------------------- */
export interface CircularGaugeProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: 'primary' | 'accent' | 'warning' | 'danger';
  label?: string;
  className?: string;
}

export const CircularGauge: React.FC<CircularGaugeProps> = ({
  value,
  size = 56,
  strokeWidth = 3.2,
  tone = 'primary',
  label,
  className,
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const colorMap = {
    primary: 'var(--primary)',
    accent: 'var(--accent)',
    warning: '#D97706',
    danger: '#E11D48',
  };
  const strokeColor = colorMap[tone];

  return (
    <div
      className={cn('relative inline-flex items-center justify-center shrink-0', className)}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90" aria-hidden="true">
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={strokeWidth}
        />
        <path
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${clamped}, 100`}
          className="transition-all duration-700 ease-out"
          style={{ filter: `drop-shadow(0 0 4px ${strokeColor})` }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-mono font-bold tabular-nums text-[var(--fg)]">
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
};

/* --------------------------------------------------------------------------
   10. ProgressStepper — Animated Step Indicator (from ONYX UI Section 5)
   -------------------------------------------------------------------------- */
export interface StepperStep {
  id: string;
  label: string;
  status: 'done' | 'active' | 'pending';
}

export const ProgressStepper: React.FC<{ steps: StepperStep[]; className?: string }> = ({
  steps,
  className,
}) => (
  <div className={cn('flex items-center w-full', className)}>
    {steps.map((step, idx) => (
      <React.Fragment key={step.id}>
        <div className="relative flex flex-col items-center shrink-0">
          <div
            className={cn(
              'w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center transition-all duration-300 z-10',
              step.status === 'done' &&
                'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]',
              step.status === 'active' &&
                'border-[var(--primary)] bg-[var(--surface)] text-[var(--primary)] mirado-glow-primary',
              step.status === 'pending' &&
                'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--fg-subtle)]'
            )}
          >
            {step.status === 'done' ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" className="kinetic-check-path" />
              </svg>
            ) : step.status === 'active' ? (
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary)] kinetic-pulse-live" />
            ) : (
              <span className="text-[11px] font-mono font-semibold">{idx + 1}</span>
            )}
          </div>
          <span
            className={cn(
              'mt-1.5 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap',
              step.status === 'done' && 'text-[var(--accent)]',
              step.status === 'active' && 'text-[var(--fg)]',
              step.status === 'pending' && 'text-[var(--fg-subtle)]'
            )}
          >
            {step.label}
          </span>
        </div>
        {idx < steps.length - 1 && (
          <div
            className={cn(
              'flex-1 h-[2px] mx-1.5 sm:mx-2 -mt-5 rounded-full transition-colors duration-300',
              step.status === 'done' ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            )}
          />
        )}
      </React.Fragment>
    ))}
  </div>
);

/* --------------------------------------------------------------------------
   11. DecorativeDivider — SVG Dividers (from ONYX Decorative Assets Sec. 4)
   -------------------------------------------------------------------------- */
export const DecorativeDivider: React.FC<{
  variant?: 'glow' | 'wave' | 'tilt' | 'steps' | 'layers' | 'frequency';
  className?: string;
}> = ({ variant = 'glow', className }) => {
  if (variant === 'glow') {
    return (
      <div
        aria-hidden="true"
        className={cn('w-full h-px my-4', className)}
        style={{
          background:
            'linear-gradient(to right, transparent, rgba(var(--primary-rgb), 0.48), transparent)',
        }}
      />
    );
  }

  return (
    <svg
      aria-hidden="true"
      className={cn('w-full h-6 sm:h-8 text-[var(--surface-subtle)]', className)}
      viewBox="0 0 1200 120"
      preserveAspectRatio="none"
      fill="currentColor"
    >
      {variant === 'wave' && (
        <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z" />
      )}
      {variant === 'tilt' && <path d="M1200 120L0 16.48V0h1200V120z" />}
      {variant === 'steps' && (
        <path d="M0,0v60h200v20h200v20h200v20h200V80h200V60h200V0H0z" />
      )}
      {variant === 'layers' && (
        <>
          <path d="M0,0V46.29c47.79,22.2,103.59,32.17,158,28,70.36-5.37,136.33-33.31,206.8-37.5C438.64,32.43,512.34,53.67,583,72.05c69.27,18,138.3,24.88,209.4,13.08,36.15-6,69.85-17.84,104.45-29.34C989.49,25,1113-14.29,1200,52.47V0Z" opacity="0.45" />
          <path d="M0,0V15.81C13,36.92,27.64,56.86,47.69,72.05,99.41,111.27,165,111,224.58,91.58c31.15-10.15,60.09-26.07,89.67-39.8,40.92-19,84.73-46,130.83-49.67,36.26-2.85,70.9,9.42,98.6,31.56,31.77,25.39,62.32,62,103.63,73,40.44,10.79,81.35-6.69,119.13-24.28s75.16-39,116.92-43.05c59.73-5.85,113.28,22.88,168.9,38.84,30.2,8.66,59,6.17,87.09-7.5,22.43-10.89,48-26.93,60.65-49.24V0Z" />
        </>
      )}
      {variant === 'frequency' && (
        <path
          d="M0 60 L40 95 L80 25 L120 95 L160 25 L200 95 L240 25 L280 95 L320 25 L360 95 L400 25 L440 95 L480 25 L520 95 L560 25 L600 95 L640 25 L680 95 L720 25 L760 95 L800 25 L840 95 L880 25 L920 95 L960 25 L1000 95 L1040 25 L1080 95 L1120 25 L1160 95 L1200 60"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
        />
      )}
    </svg>
  );
};

/* --------------------------------------------------------------------------
   12. MorphingBlob — Fluid Decorative Orb (from ONYX Section 4)
   -------------------------------------------------------------------------- */
export const MorphingBlob: React.FC<{ className?: string; tone?: 'primary' | 'accent' | 'indigo' }> = ({
  className,
  tone = 'primary',
}) => {
  const bg =
    tone === 'accent'
      ? 'bg-[var(--accent)]/15'
      : tone === 'indigo'
      ? 'bg-indigo-500/15'
      : 'bg-[var(--primary)]/15';
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute blur-3xl mirado-morph-blob', bg, className)}
    />
  );
};

/* --------------------------------------------------------------------------
   13. MarqueeStrip — Masked Infinite Ticker (from animation-clean)
   -------------------------------------------------------------------------- */
export const MarqueeStrip: React.FC<{
  children: React.ReactNode;
  className?: string;
  speedSec?: number;
}> = ({ children, className, speedSec = 36 }) => (
  <div className={cn('relative w-full overflow-hidden mirado-marquee-mask', className)}>
    <div
      className="mirado-marquee-track items-center gap-8"
      style={{ animationDuration: `${speedSec}s` }}
    >
      <div className="flex items-center gap-8 pr-8 shrink-0">{children}</div>
      <div className="flex items-center gap-8 pr-8 shrink-0" aria-hidden="true">
        {children}
      </div>
    </div>
  </div>
);

/* --------------------------------------------------------------------------
   14. FeatureRotator — Cross-Scale Card Stack (from animation-clean)
   -------------------------------------------------------------------------- */
export const FeatureRotator: React.FC<{
  items: React.ReactNode[];
  intervalMs?: number;
  className?: string;
}> = ({ items, intervalMs = 5000, className }) => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (items.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % items.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [items.length, intervalMs]);

  if (items.length === 0) return null;

  return (
    <div className={cn('relative overflow-hidden', className)}>
      {items.map((item, idx) => {
        const isActive = idx === activeIndex;
        return (
          <div
            key={idx}
            className={cn(
              'transition-all duration-500 ease-out w-full',
              idx === 0 ? 'relative' : 'absolute inset-0',
              isActive ? 'opacity-100 scale-100 z-10' : 'opacity-0 scale-95 pointer-events-none z-0'
            )}
          >
            {item}
          </div>
        );
      })}
      {items.length > 1 && (
        <div className="flex items-center justify-center gap-1.5 mt-3">
          {items.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
                idx === activeIndex ? 'w-5 bg-[var(--primary)]' : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--fg-muted)]'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
};
