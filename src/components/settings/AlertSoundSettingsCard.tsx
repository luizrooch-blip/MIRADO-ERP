'use client';

import React, { useState } from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';
import {
  AlertSoundPreferences,
  loadSoundPreferences,
  playAlertSound,
  saveSoundPreferences,
} from '../../lib/audio/alertSounds';

export const AlertSoundSettingsCard: React.FC = () => {
  const [prefs, setPrefs] = useState<AlertSoundPreferences>(() => loadSoundPreferences());

  const update = (patch: Partial<AlertSoundPreferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveSoundPreferences(next);
  };

  return (
    <div className="p-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {prefs.enabled && prefs.volume > 0 ? (
            <Volume2 size={18} className="text-[var(--primary)]" />
          ) : (
            <VolumeX size={18} className="text-[var(--fg-muted)]" />
          )}
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-[var(--fg)]">
              Alertas Sonoros Diferenciados
            </h4>
            <p className="text-[11px] text-[var(--fg-muted)]">
              Sons sutis via navegador com cooldown anti-repetição (sempre acompanhados de alerta visual).
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--fg)] cursor-pointer select-none min-h-[40px]">
          <input
            type="checkbox"
            checked={prefs.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-4 h-4 accent-[var(--primary)] rounded cursor-pointer"
          />
          <span>{prefs.enabled ? 'Ativado' : 'Silenciado'}</span>
        </label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--fg-secondary)]">Volume</span>
          <span className="font-mono tabular-nums text-[var(--fg-muted)]">{prefs.volume}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={prefs.volume}
          disabled={!prefs.enabled}
          onChange={(e) => update({ volume: Number(e.target.value) })}
          className="w-full accent-[var(--primary)] cursor-pointer disabled:opacity-40"
          aria-label="Volume dos alertas sonoros"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer min-w-0">
            <input
              type="checkbox"
              checked={prefs.playAttention}
              disabled={!prefs.enabled}
              onChange={(e) => update({ playAttention: e.target.checked })}
              className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
            />
            <span className="truncate font-medium">Atenção</span>
          </label>
          <button
            type="button"
            onClick={() => playAlertSound('attention', { force: true, prefsOverride: { ...prefs, enabled: true } })}
            className="p-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-amber-600 transition-colors cursor-pointer"
            title="Testar alerta de atenção"
          >
            <Play size={12} />
          </button>
        </div>

        <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer min-w-0">
            <input
              type="checkbox"
              checked={prefs.playSuccess}
              disabled={!prefs.enabled}
              onChange={(e) => update({ playSuccess: e.target.checked })}
              className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
            />
            <span className="truncate font-medium">Confirmação</span>
          </label>
          <button
            type="button"
            onClick={() => playAlertSound('success', { force: true, prefsOverride: { ...prefs, enabled: true } })}
            className="p-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-emerald-600 transition-colors cursor-pointer"
            title="Testar alerta de confirmação"
          >
            <Play size={12} />
          </button>
        </div>

        <div className="p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer min-w-0">
            <input
              type="checkbox"
              checked={prefs.playError}
              disabled={!prefs.enabled}
              onChange={(e) => update({ playError: e.target.checked })}
              className="w-3.5 h-3.5 accent-rose-500 cursor-pointer"
            />
            <span className="truncate font-medium">Erro</span>
          </label>
          <button
            type="button"
            onClick={() => playAlertSound('error', { force: true, prefsOverride: { ...prefs, enabled: true } })}
            className="p-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] text-[var(--fg-muted)] hover:text-rose-600 transition-colors cursor-pointer"
            title="Testar alerta de erro"
          >
            <Play size={12} />
          </button>
        </div>
      </div>
    </div>
  );
};
