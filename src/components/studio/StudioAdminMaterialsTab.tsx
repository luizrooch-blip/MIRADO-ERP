'use client';

import React, { useMemo, useState } from 'react';
import {
  Image as ImageIcon,
  Package,
  Palette,
  Save,
  Scissors,
  Search,
  Upload,
} from 'lucide-react';
import { toast } from '../Toast';
import type {
  StudioBeadShape,
  StudioComponentRole,
  StudioMaterialConfig,
  StudioMaterialFinish,
} from '../../types/studio';
import { resolveCorsSafeImageUrl } from '../../lib/studio/imageProcessor';
import { getMaterialAllowedRoles, isBeadRole } from '../../lib/studio/catalogHelpers';
import { StudioColorPicker } from './StudioColorPicker';
import { Badge, Button, Card, EmptyState } from '../ui';

export interface AdminInventoryRow {
  id: string;
  code: string;
  name: string;
  category: string;
  quantity: number;
  available: number;
  unit: string;
  status: string;
  imageUrl?: string;
  studioConfig: StudioMaterialConfig;
}

const ROLES: Array<{ id: StudioComponentRole; label: string }> = [
  { id: 'ave_maria', label: 'Conta Ave-Maria' },
  { id: 'pai_nosso', label: 'Conta Pai-Nosso' },
  { id: 'entremeio', label: 'Entremeio / Medalha' },
  { id: 'crucifixo', label: 'Crucifixo / Cruz' },
  { id: 'tulipa', label: 'Tulipa' },
  { id: 'passante', label: 'Passante' },
  { id: 'contra_pino', label: 'Contra pino' },
  { id: 'separador', label: 'Separador / Rondel' },
  { id: 'fio_corrente', label: 'Fio / Corrente' },
  { id: 'embalagem', label: 'Embalagem' },
];

const FINISHES: Array<{ id: StudioMaterialFinish; label: string }> = [
  { id: 'perola', label: 'Pérola' },
  { id: 'cristal', label: 'Cristal' },
  { id: 'metal_dourado', label: 'Metal Dourado' },
  { id: 'metal_prata', label: 'Metal Prata / Níquel' },
  { id: 'metal_envelhecido', label: 'Ouro Velho / Bronze' },
  { id: 'madeira', label: 'Madeira Nobre' },
  { id: 'pedra_natural', label: 'Pedra Natural' },
  { id: 'resina', label: 'Resina' },
  { id: 'fio_encerado', label: 'Fio Encerado' },
  { id: 'fio_torcido', label: 'Fio Torcido' },
  { id: 'cordao', label: 'Cordão / Fio' },
  { id: 'corrente', label: 'Corrente Metálica' },
];

const SHAPES: Array<{ id: StudioBeadShape; label: string }> = [
  { id: 'sphere', label: 'Circular / Esfera' },
  { id: 'faceted', label: 'Facetada' },
  { id: 'baroque', label: 'Barroca' },
  { id: 'oval', label: 'Oval' },
  { id: 'cylinder', label: 'Cilíndrica' },
  { id: 'tulipa', label: 'Tulipa' },
  { id: 'passante', label: 'Passante' },
  { id: 'eye_pin', label: 'Contra pino' },
  { id: 'rondelle', label: 'Rondel' },
  { id: 'medal', label: 'Medalha / Entremeio' },
  { id: 'cross', label: 'Crucifixo' },
  { id: 'cord', label: 'Fio / Corrente' },
];

const inputCompactClass =
  'w-full px-3 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)]';

interface StudioAdminMaterialsTabProps {
  rows: AdminInventoryRow[];
  dirtyIds: string[];
  saving: boolean;
  processingBatch: boolean;
  onUpdateRow: (
    row: AdminInventoryRow,
    patch: Partial<StudioMaterialConfig>,
    options?: { stageOnly?: boolean; debounceMs?: number; silent?: boolean }
  ) => void;
  onBatchCircular: () => void;
  onSaveAndSync: () => void;
  onEditPhoto: (row: AdminInventoryRow) => void;
  onUploadPhoto?: (row: AdminInventoryRow, dataUrl: string) => void;
}

export function StudioAdminMaterialsTab({
  rows,
  dirtyIds,
  saving,
  processingBatch,
  onUpdateRow,
  onBatchCircular,
  onSaveAndSync,
  onEditPhoto,
  onUploadPhoto,
}: StudioAdminMaterialsTabProps) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'hidden' | 'no_photo' | 'out'>('all');
  const [expandedColorId, setExpandedColorId] = useState<string | null>(null);

  const handlePhotoFileChange = (row: AdminInventoryRow, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Formato inválido', 'Envie apenas imagens JPEG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error('Arquivo muito grande', 'A fotografia deve ter no máximo 3 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && onUploadPhoto) {
        onUploadPhoto(row, reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const counts = useMemo(() => {
    return {
      total: rows.length,
      enabled: rows.filter((r) => r.studioConfig.enabled !== false).length,
      noPhoto: rows.filter((r) => !r.imageUrl).length,
      out: rows.filter((r) => r.available <= 0).length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (roleFilter !== 'all' && r.studioConfig.role !== roleFilter) return false;
      if (statusFilter === 'enabled' && r.studioConfig.enabled === false) return false;
      if (statusFilter === 'hidden' && r.studioConfig.enabled !== false) return false;
      if (statusFilter === 'no_photo' && r.imageUrl) return false;
      if (statusFilter === 'out' && r.available > 0) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.studioConfig.colorName || '').toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, roleFilter, statusFilter]);

  return (
    <div className="space-y-4">
      <Card padding="md" className="space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--fg-muted)]">
            <span>
              <strong className="text-[var(--fg)] font-mono">{counts.total}</strong> insumos do Estoque
            </span>
            <Badge variant="success" size="sm">{counts.enabled} publicados</Badge>
            {counts.noPhoto > 0 && <Badge variant="warning" size="sm">{counts.noPhoto} sem foto</Badge>}
            {counts.out > 0 && <Badge variant="danger" size="sm">{counts.out} sem estoque</Badge>}
            {dirtyIds.length > 0 ? (
              <Badge variant="info" size="sm">Salvando / {dirtyIds.length} pendente(s)</Badge>
            ) : (
              <Badge variant="success" size="sm">Sincronizado</Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="subtle"
              size="sm"
              isLoading={processingBatch}
              leftIcon={<Scissors className="w-3.5 h-3.5" />}
              onClick={onBatchCircular}
              className="min-h-[38px]"
            >
              Ajustar Fotos em Lote
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={onSaveAndSync}
              className="min-h-[38px]"
            >
              {dirtyIds.length > 0 ? `Salvar (${dirtyIds.length})` : 'Salvar e Sincronizar'}
            </Button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <div className="relative sm:col-span-6">
            <Search className="w-4 h-4 text-[var(--fg-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar insumo por nome, código ou cor…"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="sm:col-span-3 h-10 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs"
          >
            <option value="all">Todas as funções</option>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="sm:col-span-3 h-10 px-3 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs"
          >
            <option value="all">Todos os status</option>
            <option value="enabled">Publicados</option>
            <option value="hidden">Ocultos</option>
            <option value="no_photo">Sem foto</option>
            <option value="out">Sem estoque</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package size={26} />}
          title={rows.length === 0 ? 'Nenhum insumo cadastrado' : 'Nenhum insumo corresponde ao filtro'}
          description={
            rows.length === 0
              ? 'Cadastre materiais no módulo Estoque para publicá-los no Studio 2D.'
              : 'Limpe a busca ou altere o filtro de função/status para ver mais materiais.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const cfg = row.studioConfig;
            const isBead = isBeadRole(cfg.role);
            const allowedRoles = getMaterialAllowedRoles(cfg);
            const canBeAm = allowedRoles.includes('ave_maria');
            const canBePn = allowedRoles.includes('pai_nosso');
            const useSolid = Boolean(cfg.useSolidColor || !row.imageUrl);
            const isDirty = dirtyIds.includes(row.id);
            const solidHex = cfg.hexColor || '#D4A039';
            const thumb = useSolid
              ? ''
              : cfg.cutoutDataUrl || resolveCorsSafeImageUrl(row.imageUrl || '');

            const toggleBeadRole = (target: 'ave_maria' | 'pai_nosso') => {
              let next: StudioComponentRole[];
              if (allowedRoles.includes(target)) {
                next = allowedRoles.filter((r) => r !== target);
                if (next.length === 0) return; // keep at least one role active
              } else {
                next = [...allowedRoles.filter((r) => isBeadRole(r)), target];
              }
              const nextPrimary: StudioComponentRole = next.includes(cfg.role) ? cfg.role : next[0];
              onUpdateRow(
                row,
                { role: nextPrimary, allowedRoles: next },
                { silent: true }
              );
            };

            return (
              <Card
                key={row.id}
                padding="sm"
                className={`space-y-3 transition-shadow ${
                  isDirty ? 'ring-1 ring-[var(--primary)]/50' : ''
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  <div className="lg:col-span-5 flex items-center gap-3 min-w-0">
                    <div
                      className={`w-14 h-14 bg-[#F4F6FA] border border-[var(--border)] shrink-0 overflow-hidden flex items-center justify-center ${
                        isBead ? 'rounded-full p-0.5' : 'rounded-xl p-1'
                      }`}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={row.name}
                          className={`w-full h-full ${isBead ? 'object-cover rounded-full' : 'object-contain'}`}
                        />
                      ) : (
                        <span
                          className={`border border-black/15 shadow-inner ${
                            cfg.role === 'fio_corrente'
                              ? 'w-10 h-2.5 rounded-full'
                              : isBead
                              ? 'w-11 h-11 rounded-full'
                              : 'w-9 h-9 rounded-lg'
                          }`}
                          style={{
                            background: `radial-gradient(circle at 32% 30%, #FFFFFF55, ${solidHex} 45%, #00000044 100%)`,
                            backgroundColor: solidHex,
                          }}
                          title={cfg.colorName || solidHex}
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs sm:text-[13px] font-bold text-[var(--fg)] truncate">{row.name}</p>
                      <p className="text-[11px] text-[var(--fg-muted)] font-mono">
                        {row.code} · Disp:{' '}
                        <span className={row.available <= 0 ? 'text-rose-600 font-bold' : ''}>
                          {row.available} {row.unit}
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={cfg.enabled !== false}
                            onChange={(e) => onUpdateRow(row, { enabled: e.target.checked }, { silent: true })}
                          />
                          Publicar
                        </label>

                        <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[10.5px] font-semibold">
                          <button
                            type="button"
                            disabled={!row.imageUrl}
                            onClick={() => onUpdateRow(row, { useSolidColor: false }, { silent: true })}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors ${
                              !useSolid
                                ? 'bg-[var(--surface)] text-[var(--fg)] shadow-2xs'
                                : 'text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-40'
                            } cursor-pointer disabled:cursor-not-allowed`}
                          >
                            <ImageIcon className="w-3 h-3" />
                            Foto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateRow(
                                row,
                                {
                                  useSolidColor: true,
                                  hexColor: solidHex,
                                  colorName: cfg.colorName,
                                },
                                { silent: true }
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                              useSolid
                                ? 'bg-[var(--surface)] text-[var(--fg)] shadow-2xs'
                                : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                            }`}
                          >
                            <Palette className="w-3 h-3" />
                            Cor
                          </button>
                        </div>

                        {isBead && (
                          <div
                            className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[10.5px] font-bold"
                            title="Define onde esta conta aparece no Studio: Ave-Maria, Pai-Nosso ou ambas"
                          >
                            <button
                              type="button"
                              aria-pressed={canBeAm}
                              onClick={() => toggleBeadRole('ave_maria')}
                              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                canBeAm
                                  ? 'bg-[var(--primary)] text-white shadow-2xs'
                                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                              }`}
                            >
                              AM
                            </button>
                            <button
                              type="button"
                              aria-pressed={canBePn}
                              onClick={() => toggleBeadRole('pai_nosso')}
                              className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                canBePn
                                  ? 'bg-[#12151E] text-white shadow-2xs'
                                  : 'text-[var(--fg-muted)] hover:text-[var(--fg)]'
                              }`}
                            >
                              PN
                            </button>
                          </div>
                        )}

                        {onUploadPhoto && (
                          <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer">
                            <Upload className="w-3 h-3" />
                            <span>{row.imageUrl ? 'Trocar foto' : 'Enviar foto'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,image/gif"
                              className="hidden"
                              onChange={(e) => handlePhotoFileChange(row, e)}
                            />
                          </label>
                        )}

                        {row.imageUrl && !useSolid && (
                          <button
                            type="button"
                            onClick={() => onEditPhoto(row)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <Scissors className="w-3 h-3" />
                            Ajustar recorte
                          </button>
                        )}

                        {!useSolid && (
                          <button
                            type="button"
                            onClick={() => setExpandedColorId((cur) => (cur === row.id ? null : row.id))}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fg-secondary)] hover:text-[var(--primary)] cursor-pointer"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: solidHex }}
                            />
                            <span>{cfg.colorName || 'Extrair cor da foto'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <select
                      aria-label={`Função de ${row.name}`}
                      value={cfg.role}
                      onChange={(e) => {
                        const nextRole = e.target.value as StudioComponentRole;
                        const nextAllowed: StudioComponentRole[] = isBeadRole(nextRole)
                          ? Array.from(new Set([...(cfg.allowedRoles?.filter((r) => isBeadRole(r)) || ['ave_maria', 'pai_nosso']), nextRole]))
                          : [nextRole];
                        onUpdateRow(row, { role: nextRole, allowedRoles: nextAllowed }, { silent: true });
                      }}
                      className={inputCompactClass}
                    >
                      {ROLES.map((r) => (
                        <option key={r.id} value={r.id}>{r.label}</option>
                      ))}
                    </select>
                    <select
                      aria-label={`Acabamento de ${row.name}`}
                      value={cfg.finish}
                      onChange={(e) =>
                        onUpdateRow(row, { finish: e.target.value as StudioMaterialFinish }, { silent: true })
                      }
                      className={inputCompactClass}
                    >
                      {FINISHES.map((f) => (
                        <option key={f.id} value={f.id}>{f.label}</option>
                      ))}
                    </select>
                    <select
                      aria-label={`Formato de ${row.name}`}
                      value={cfg.shape || 'sphere'}
                      onChange={(e) =>
                        onUpdateRow(row, { shape: e.target.value as StudioBeadShape }, { silent: true })
                      }
                      className={inputCompactClass}
                    >
                      {SHAPES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                    <input
                      aria-label={`Tamanho em mm de ${row.name}`}
                      type="number"
                      min={1}
                      max={80}
                      value={cfg.beadSizeMm || 8}
                      onChange={(e) =>
                        onUpdateRow(row, { beadSizeMm: Number(e.target.value) || 8 }, { debounceMs: 500, silent: true })
                      }
                      className={`${inputCompactClass} font-mono`}
                    />
                  </div>
                </div>

                {(useSolid || expandedColorId === row.id) && (
                  <div className="pt-2.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 -mx-3 -mb-3 px-3 py-2.5 rounded-b-xl space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="block space-y-1 text-[11px]">
                        <span className="font-semibold text-[var(--fg-secondary)]">Nome exibido no Studio</span>
                        <input
                          type="text"
                          value={cfg.displayName ?? row.name}
                          onChange={(e) =>
                            onUpdateRow(row, { displayName: e.target.value }, { debounceMs: 500, silent: true })
                          }
                          placeholder={row.name}
                          className={inputCompactClass}
                        />
                      </label>
                      <div className="text-[11px] text-[var(--fg-muted)] flex items-end pb-2">
                        {useSolid
                          ? 'Modo cor sólida: salva automaticamente e renderiza no terço 2D.'
                          : 'A cor e o nome abaixo alimentam o filtro de cores no Estúdio do Cliente.'}
                      </div>
                    </div>
                    <StudioColorPicker
                      compact
                      label="Cor associada ao material (hex, canetinha ou amostra da foto)"
                      value={solidHex}
                      colorName={cfg.colorName}
                      sampleImageUrl={row.imageUrl}
                      onChange={(hex, source) => {
                        const switchToSolid =
                          useSolid || source === 'photo' || source === 'eyedropper' || source === 'native';
                        onUpdateRow(
                          row,
                          {
                            useSolidColor: switchToSolid,
                            hexColor: hex,
                          },
                          source === 'photo' || source === 'eyedropper'
                            ? { silent: false }
                            : { debounceMs: 350, silent: true }
                        );
                      }}
                      onColorNameChange={(name) =>
                        onUpdateRow(row, { colorName: name }, { debounceMs: 500, silent: true })
                      }
                    />
                    {row.imageUrl && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRow(
                              row,
                              { useSolidColor: true, hexColor: solidHex, colorName: cfg.colorName },
                              { silent: false }
                            )
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            useSolid
                              ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                              : 'bg-white text-[var(--fg-secondary)] border-[var(--border)] hover:border-[var(--primary)]'
                          }`}
                        >
                          Usar cor sólida no Studio ({solidHex})
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRow(row, { useSolidColor: false }, { silent: false })
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            !useSolid
                              ? 'bg-[#12151E] text-white border-[#12151E]'
                              : 'bg-white text-[var(--fg-secondary)] border-[var(--border)] hover:border-[#12151E]'
                          }`}
                        >
                          Usar foto no Studio
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}

          {dirtyIds.length > 0 && (
            <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--primary-soft-border)] bg-[var(--surface)]/95 backdrop-blur-md px-4 py-3 shadow-[var(--shadow-elevated)]">
              <span className="text-xs font-semibold text-[var(--fg)]">
                {dirtyIds.length} material(is) com alterações pendentes
              </span>
              <Button
                variant="primary"
                size="sm"
                isLoading={saving}
                leftIcon={<Save className="w-3.5 h-3.5" />}
                onClick={onSaveAndSync}
                className="min-h-[40px]"
              >
                Salvar e Sincronizar ({dirtyIds.length})
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
