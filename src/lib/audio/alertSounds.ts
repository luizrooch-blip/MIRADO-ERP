'use client';

export type AlertSoundKind = 'attention' | 'success' | 'error';

export interface AlertSoundPreferences {
  enabled: boolean;
  volume: number; // 0 to 100
  playAttention: boolean;
  playSuccess: boolean;
  playError: boolean;
}

export const DEFAULT_SOUND_PREFERENCES: AlertSoundPreferences = {
  enabled: true,
  volume: 55,
  playAttention: true,
  playSuccess: true,
  playError: true,
};

const STORAGE_KEY = 'mirado_sound_prefs_v1';
const COOLDOWN_MS: Record<AlertSoundKind, number> = {
  attention: 15_000,
  success: 1_200,
  error: 4_000,
};

const lastPlayedAt: Partial<Record<AlertSoundKind, number>> = {};
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function loadSoundPreferences(): AlertSoundPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_SOUND_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFERENCES };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : DEFAULT_SOUND_PREFERENCES.enabled,
      volume:
        typeof parsed?.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(100, Math.round(parsed.volume)))
          : DEFAULT_SOUND_PREFERENCES.volume,
      playAttention:
        typeof parsed?.playAttention === 'boolean' ? parsed.playAttention : DEFAULT_SOUND_PREFERENCES.playAttention,
      playSuccess:
        typeof parsed?.playSuccess === 'boolean' ? parsed.playSuccess : DEFAULT_SOUND_PREFERENCES.playSuccess,
      playError:
        typeof parsed?.playError === 'boolean' ? parsed.playError : DEFAULT_SOUND_PREFERENCES.playError,
    };
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

export function saveSoundPreferences(prefs: AlertSoundPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent('mirado_sound_prefs_changed', { detail: prefs }));
  } catch {
    // ignore storage errors
  }
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  wave: OscillatorType = 'sine'
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime + startOffsetSec);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffsetSec);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), ctx.currentTime + startOffsetSec + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffsetSec + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffsetSec);
  osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.03);
}

/**
 * Plays a distinct, non-intrusive Web Audio cue respecting user preferences and cooldown.
 * Never throws; always paired with visual alerts/toasts in the UI.
 */
export function playAlertSound(
  kind: AlertSoundKind,
  options?: { force?: boolean; prefsOverride?: AlertSoundPreferences }
): boolean {
  const prefs = options?.prefsOverride || loadSoundPreferences();
  if (!options?.force) {
    if (!prefs.enabled || prefs.volume <= 0) return false;
    if (kind === 'attention' && !prefs.playAttention) return false;
    if (kind === 'success' && !prefs.playSuccess) return false;
    if (kind === 'error' && !prefs.playError) return false;

    const now = Date.now();
    const prev = lastPlayedAt[kind] || 0;
    if (now - prev < COOLDOWN_MS[kind]) return false;
    lastPlayedAt[kind] = now;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;
  const volScale = Math.max(0.04, Math.min(1, prefs.volume / 100)) * 0.16;

  try {
    if (kind === 'attention') {
      // Warm double bell alert for stock criticality / operational attention
      playTone(ctx, 587.33, 0, 0.22, volScale, 'triangle');
      playTone(ctx, 440.0, 0.2, 0.28, volScale * 0.9, 'triangle');
    } else if (kind === 'success') {
      // Subtle ascending confirmation chime
      playTone(ctx, 523.25, 0, 0.12, volScale * 0.7, 'sine');
      playTone(ctx, 783.99, 0.09, 0.18, volScale * 0.65, 'sine');
    } else {
      // Clear low intervention pulse
      playTone(ctx, 311.13, 0, 0.16, volScale * 0.95, 'sawtooth');
      playTone(ctx, 261.63, 0.16, 0.24, volScale * 0.9, 'triangle');
    }
    return true;
  } catch {
    return false;
  }
}

export function unlockAudioOnFirstInteraction(): void {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    getAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}
