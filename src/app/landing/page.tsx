import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { ErpClientShell } from '../../components/ErpClientShell';
import { isSupabaseConfigured } from '../../lib/supabase/client';
import { isStripeConfigured } from '../../lib/stripe/client';
import { isResendConfigured } from '../../lib/email/resend';

export const dynamic = 'force-dynamic';

function readLandingMediaFlags() {
  const videosDir = path.join(process.cwd(), 'public', 'videos');
  const screenshotsDir = path.join(process.cwd(), 'public', 'images', 'screenshots');
  const demoVideoMp4 = fs.existsSync(path.join(videosDir, 'mirado-estudio-2d-demo.mp4'));
  const demoVideoWebm = fs.existsSync(path.join(videosDir, 'mirado-estudio-2d-demo.webm'));
  let demoVideoChapters: Array<{ step: number; title: string; startSec: number }> = [];
  const chaptersPath = path.join(videosDir, 'mirado-estudio-2d-chapters.json');
  if (fs.existsSync(chaptersPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(chaptersPath, 'utf8'));
      if (Array.isArray(parsed?.chapters)) {
        demoVideoChapters = parsed.chapters;
      }
    } catch {
      // ignore invalid chapters JSON
    }
  }
  const availableModuleScreenshots = fs.existsSync(screenshotsDir)
    ? fs
        .readdirSync(screenshotsDir)
        .filter((file) => /^module-\d+-[a-z0-9-]+\.(png|webp|jpg|jpeg)$/i.test(file))
        .map((file) => `/images/screenshots/${file}`)
    : [];

  return {
    hasDemoVideo: demoVideoMp4 || demoVideoWebm,
    demoVideoMp4,
    demoVideoWebm,
    demoVideoChapters,
    availableModuleScreenshots,
  };
}

export default async function LandingRoutePage() {
  const media = readLandingMediaFlags();
  const stackCapabilities = {
    supabase: isSupabaseConfigured(),
    stripe: isStripeConfigured(),
    resend: isResendConfigured(),
    geminiOcr: Boolean(process.env.GEMINI_API_KEY),
    ...media,
  };

  return (
    <ErpClientShell
      stackCapabilities={stackCapabilities}
      initialScreen="landing"
    />
  );
}
