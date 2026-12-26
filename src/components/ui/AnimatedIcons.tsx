'use client';

import React, { useState } from 'react';
import { cn } from '../../lib/utils';

/* --------------------------------------------------------------------------
   MIRADO Centralized SVG Sprite Icon Library (50 icons from File 14 — Sec. 1)
   Mount <MiradoSpriteSheet /> once in the app root (e.g. AppShell), and use
   <SpriteIcon name="nav-dashboard" /> anywhere with consistent 2px stroke.
   -------------------------------------------------------------------------- */
export type SpriteIconName =
  // Navigation (8)
  | 'nav-dashboard' | 'nav-projects' | 'nav-tasks' | 'nav-calendar'
  | 'nav-messages' | 'nav-team' | 'nav-reports' | 'nav-settings'
  // Actions (10)
  | 'act-add' | 'act-edit' | 'act-delete' | 'act-save' | 'act-cancel'
  | 'act-upload' | 'act-download' | 'act-share' | 'act-print' | 'act-export'
  // Status (6)
  | 'stat-success' | 'stat-error' | 'stat-warning' | 'stat-info'
  | 'stat-loading' | 'stat-pending'
  // Communication (8)
  | 'comm-email' | 'comm-phone' | 'comm-chat' | 'comm-video'
  | 'comm-notify' | 'comm-comment' | 'comm-mention' | 'comm-reaction'
  // Content (8)
  | 'cont-doc' | 'cont-image' | 'cont-video' | 'cont-audio'
  | 'cont-link' | 'cont-code' | 'cont-table' | 'cont-pres'
  // System (10)
  | 'sys-search' | 'sys-filter' | 'sys-sort' | 'sys-refresh' | 'sys-undo'
  | 'sys-redo' | 'sys-fullscreen' | 'sys-zoomin' | 'sys-zoomout' | 'sys-close';

export const MiradoSpriteSheet: React.FC = () => (
  <svg style={{ display: 'none' }} aria-hidden="true">
    <defs>
      {/* NAVIGATION */}
      <symbol id="mirado-nav-dashboard" viewBox="0 0 24 24"><rect height="7" width="7" x="3" y="3" /><rect height="7" width="7" x="14" y="3" /><rect height="7" width="7" x="14" y="14" /><rect height="7" width="7" x="3" y="14" /></symbol>
      <symbol id="mirado-nav-projects" viewBox="0 0 24 24"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></symbol>
      <symbol id="mirado-nav-tasks" viewBox="0 0 24 24"><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></symbol>
      <symbol id="mirado-nav-calendar" viewBox="0 0 24 24"><rect height="18" rx="2" ry="2" width="18" x="3" y="4" /><line x1="16" x2="16" y1="2" y2="6" /><line x1="8" x2="8" y1="2" y2="6" /><line x1="3" x2="21" y1="10" y2="10" /></symbol>
      <symbol id="mirado-nav-messages" viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></symbol>
      <symbol id="mirado-nav-team" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></symbol>
      <symbol id="mirado-nav-reports" viewBox="0 0 24 24"><line x1="18" x2="18" y1="20" y2="10" /><line x1="12" x2="12" y1="20" y2="4" /><line x1="6" x2="6" y1="20" y2="14" /></symbol>
      <symbol id="mirado-nav-settings" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></symbol>
      {/* ACTIONS */}
      <symbol id="mirado-act-add" viewBox="0 0 24 24"><line x1="12" x2="12" y1="5" y2="19" /><line x1="5" x2="19" y1="12" y2="12" /></symbol>
      <symbol id="mirado-act-edit" viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" /></symbol>
      <symbol id="mirado-act-delete" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" /></symbol>
      <symbol id="mirado-act-save" viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></symbol>
      <symbol id="mirado-act-cancel" viewBox="0 0 24 24"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></symbol>
      <symbol id="mirado-act-upload" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" x2="12" y1="3" y2="15" /></symbol>
      <symbol id="mirado-act-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" /></symbol>
      <symbol id="mirado-act-share" viewBox="0 0 24 24"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" x2="15.42" y1="13.51" y2="17.49" /><line x1="15.41" x2="8.59" y1="6.51" y2="10.49" /></symbol>
      <symbol id="mirado-act-print" viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect height="8" width="12" x="6" y="14" /></symbol>
      <symbol id="mirado-act-export" viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /><polyline points="7 11 12 16 17 11" /><line x1="12" x2="12" y1="16" y2="4" /></symbol>
      {/* STATUS */}
      <symbol id="mirado-stat-success" viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" /></symbol>
      <symbol id="mirado-stat-error" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="15" x2="9" y1="9" y2="15" /><line x1="9" x2="15" y1="9" y2="15" /></symbol>
      <symbol id="mirado-stat-warning" viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" /><line x1="12" x2="12" y1="9" y2="13" /><line x1="12" x2="12.01" y1="17" y2="17" /></symbol>
      <symbol id="mirado-stat-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="16" y2="12" /><line x1="12" x2="12.01" y1="8" y2="8" /></symbol>
      <symbol id="mirado-stat-loading" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-6.219-8.56" /></symbol>
      <symbol id="mirado-stat-pending" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></symbol>
      {/* COMMUNICATION */}
      <symbol id="mirado-comm-email" viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></symbol>
      <symbol id="mirado-comm-phone" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></symbol>
      <symbol id="mirado-comm-chat" viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></symbol>
      <symbol id="mirado-comm-video" viewBox="0 0 24 24"><polygon points="23 7 16 12 23 17 23 7" /><rect height="14" rx="2" ry="2" width="15" x="1" y="5" /></symbol>
      <symbol id="mirado-comm-notify" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></symbol>
      <symbol id="mirado-comm-comment" viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></symbol>
      <symbol id="mirado-comm-mention" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94" /></symbol>
      <symbol id="mirado-comm-reaction" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" /></symbol>
      {/* CONTENT */}
      <symbol id="mirado-cont-doc" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" x2="8" y1="13" y2="13" /><line x1="16" x2="8" y1="17" y2="17" /><polyline points="10 9 9 9 8 9" /></symbol>
      <symbol id="mirado-cont-image" viewBox="0 0 24 24"><rect height="18" rx="2" ry="2" width="18" x="3" y="3" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></symbol>
      <symbol id="mirado-cont-video" viewBox="0 0 24 24"><rect height="20" rx="2.18" ry="2.18" width="20" x="2" y="2" /><line x1="7" x2="7" y1="2" y2="22" /><line x1="17" x2="17" y1="2" y2="22" /><line x1="2" x2="22" y1="12" y2="12" /></symbol>
      <symbol id="mirado-cont-audio" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" x2="12" y1="19" y2="23" /><line x1="8" x2="16" y1="23" y2="23" /></symbol>
      <symbol id="mirado-cont-link" viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></symbol>
      <symbol id="mirado-cont-code" viewBox="0 0 24 24"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></symbol>
      <symbol id="mirado-cont-table" viewBox="0 0 24 24"><rect height="18" rx="2" ry="2" width="18" x="3" y="3" /><line x1="3" x2="21" y1="9" y2="9" /><line x1="3" x2="21" y1="15" y2="15" /><line x1="12" x2="12" y1="3" y2="21" /></symbol>
      <symbol id="mirado-cont-pres" viewBox="0 0 24 24"><path d="M2 3h20" /><path d="M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3" /><path d="m7 21 5-5 5 5" /></symbol>
      {/* SYSTEM */}
      <symbol id="mirado-sys-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><line x1="21" x2="16.65" y1="21" y2="16.65" /></symbol>
      <symbol id="mirado-sys-filter" viewBox="0 0 24 24"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" /></symbol>
      <symbol id="mirado-sys-sort" viewBox="0 0 24 24"><path d="M11 5h10" /><path d="M11 9h7" /><path d="M11 13h4" /><path d="M3 17l3 3 3-3" /><path d="M6 18V4" /></symbol>
      <symbol id="mirado-sys-refresh" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></symbol>
      <symbol id="mirado-sys-undo" viewBox="0 0 24 24"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" /></symbol>
      <symbol id="mirado-sys-redo" viewBox="0 0 24 24"><path d="M21 7v6h-6" /><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7" /></symbol>
      <symbol id="mirado-sys-fullscreen" viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M16 3h3a2 2 0 0 1 2 2v3" /><path d="M8 21H5a2 2 0 0 1-2-2v-3" /><path d="M16 21h3a2 2 0 0 1 2-2v-3" /></symbol>
      <symbol id="mirado-sys-zoomin" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><line x1="21" x2="16.65" y1="21" y2="16.65" /><line x1="11" x2="11" y1="8" y2="14" /><line x1="8" x2="14" y1="11" y2="11" /></symbol>
      <symbol id="mirado-sys-zoomout" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8" /><line x1="21" x2="16.65" y1="21" y2="16.65" /><line x1="8" x2="14" y1="11" y2="11" /></symbol>
      <symbol id="mirado-sys-close" viewBox="0 0 24 24"><line x1="18" x2="6" y1="6" y2="18" /><line x1="6" x2="18" y1="6" y2="18" /></symbol>
    </defs>
  </svg>
);

export const SpriteIcon: React.FC<{
  name: SpriteIconName;
  size?: number;
  interactive?: boolean;
  className?: string;
}> = ({ name, size = 18, interactive = false, className }) => (
  <svg
    width={size}
    height={size}
    className={cn(
      'mirado-sprite-icon shrink-0',
      interactive && 'mirado-sprite-icon-interactive',
      className
    )}
    aria-hidden="true"
  >
    <use href={`#mirado-${name}`} />
  </svg>
);

/* --------------------------------------------------------------------------
   Kinetic Micro-Interaction Icons (from KINETIC v2.0 Section 3)
   -------------------------------------------------------------------------- */

/** Animated Trash Icon — lid tilts up and inner bars fade on hover */
export const AnimatedTrashIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cn('overflow-visible shrink-0', className)}
    aria-hidden="true"
  >
    <g className="kinetic-trash-lid">
      <line x1="3" y1="6" x2="21" y2="6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </g>
    <g>
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <g className="kinetic-trash-lines">
        <line x1="10" y1="11" x2="10" y2="17" />
        <line x1="14" y1="11" x2="14" y2="17" />
      </g>
    </g>
  </svg>
);

/** Animated Download Action — morphs arrow -> progress ring -> check mark */
export const AnimatedDownloadButton: React.FC<{
  onClick?: () => void | Promise<void>;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({ onClick, label = 'Exportar', size = 'sm', className }) => {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'done'>('idle');

  const handleClick = async () => {
    if (phase !== 'idle') return;
    setPhase('loading');
    try {
      await onClick?.();
    } finally {
      setTimeout(() => {
        setPhase('done');
        setTimeout(() => setPhase('idle'), 1700);
      }, 450);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] text-[var(--fg-secondary)] hover:text-[var(--fg)] font-semibold transition-all cursor-pointer active:scale-[0.97]',
        size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm',
        phase === 'done' && 'border-emerald-500/40 text-emerald-600 dark:text-emerald-400',
        className
      )}
    >
      <span className="relative w-4 h-4 flex items-center justify-center shrink-0">
        {phase === 'idle' && (
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        )}
        {phase === 'loading' && (
          <svg viewBox="25 25 50 50" className="w-4 h-4 animate-spin text-[var(--primary)]">
            <circle cx="50" cy="50" r="20" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="5" />
            <circle cx="50" cy="50" r="20" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray="65 200" />
          </svg>
        )}
        {phase === 'done' && (
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="20 6 9 17 4 12" className="kinetic-check-path" />
          </svg>
        )}
      </span>
      <span>{phase === 'done' ? 'Concluído' : label}</span>
    </button>
  );
};
