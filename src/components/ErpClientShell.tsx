'use client';

import React from 'react';
import App from '../App';
import { ErrorBoundary } from './ui/ErrorBoundary';
import type { BillingCycle } from '../domain/types/auth';

export interface ServerStackCapabilities {
  supabase: boolean;
  stripe: boolean;
  resend: boolean;
  geminiOcr: boolean;
  hasDemoVideo?: boolean;
  demoVideoMp4?: boolean;
  demoVideoWebm?: boolean;
  demoVideoChapters?: Array<{ step: number; title: string; startSec: number }>;
  availableModuleScreenshots?: string[];
}

export interface ErpClientShellProps {
  stackCapabilities?: ServerStackCapabilities;
  initialScreen?: 'app' | 'landing' | 'auth';
  initialAuthMode?: 'login' | 'register' | 'recover' | 'verify' | 'reset';
  initialBillingCycle?: BillingCycle;
}

export function ErpClientShell({
  stackCapabilities,
  initialScreen = 'app',
  initialAuthMode = 'login',
  initialBillingCycle = 'semiannual',
}: ErpClientShellProps) {
  return (
    <ErrorBoundary>
      <div data-stack-capabilities={stackCapabilities ? JSON.stringify(stackCapabilities) : undefined}>
        <App
          stackCapabilities={stackCapabilities}
          initialScreen={initialScreen}
          initialAuthMode={initialAuthMode}
          initialBillingCycle={initialBillingCycle}
        />
      </div>
    </ErrorBoundary>
  );
}
