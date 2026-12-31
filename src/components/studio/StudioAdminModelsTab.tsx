'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  RosaryTemplate,
  StudioComponentRole,
  StudioMaterialConfig,
} from '../../types/studio';
import { Badge, Button, Card } from '../ui';

interface AdminInventorySummary {
  id: string;
  name: string;
  code: string;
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

const STRUCTURAL_PRESETS: Array<{ label: string; patch: Partial<RosaryTemplate> }> = [
  {
    label: 'Terço 5×10',
    patch: {
      name: 'Santo Terço',
      subtitle: '5 Mistérios · 59 Contas',
      category: 'Terços',
      decadesCount: 5,
      avePerDecade: 10,
      stemAveCount: 3,
      stemPaiCount: 2,
      cordMetersPerUnit: 1.8,
      estimatedMinutes: 45,
      includeSpacers: false,
      constructionMode: 'chain',
    },
  },
  {
    label: 'Rosário 15×10',
    patch: {
      name: 'Rosário Completo',
      subtitle: '15 Mistérios · 159 Contas',
      category: 'Rosários',
      decadesCount: 15,
      avePerDecade: 10,
      stemAveCount: 3,
      stemPaiCount: 2,
      cordMetersPerUnit: 3.6,
      estimatedMinutes: 110,
      includeSpacers: false,
      constructionMode: 'chain',
    },
  },
  {
    label: 'Dezena 1×10',
    patch: {
      name: 'Dezena de Mão',
      subtitle: '1 Mistério · 11 Contas',
      category: 'Dezenas',
      decadesCount: 1,
      avePerDecade: 10,
      stemAveCount: 0,
      stemPaiCount: 1,
      cordMetersPerUnit: 0.6,
      estimatedMinutes: 20,
      includeSpacers: false,
      constructionMode: 'chain',
    },
  },
  {
    label: 'Sete Dores 7×7',
    patch: {
      name: 'Coroa das Sete Dores',
      subtitle: '7 Septenários · 3 Contas finais',
      category: 'Coroas',
      decadesCount: 7,
      avePerDecade: 7,
      stemAveCount: 3,
      stemPaiCount: 1,
      cordMetersPerUnit: 1.9,
      estimatedMinutes: 55,
      includeSpacers: false,
      constructionMode: 'chain',
    },
  },
  {
    label: 'São Miguel 9×3',
    patch: {
      name: 'Coroa de São Miguel',
      subtitle: '9 Saudações · 4 Contas finais',
      category: 'Coroas',
      decadesCount: 9,
      avePerDecade: 3,
      stemAveCount: 4,
      stemPaiCount: 1,
      cordMetersPerUnit: 1.3,
      estimatedMinutes: 40,
      includeSpacers: false,
      constructionMode: 'wired',
    },
  },
];

const inputCompactClass =
  'w-full px-3 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] text-xs focus:outline-hidden focus:ring-2 focus:ring-[var(--focus-ring)] focus:border-[var(--primary)]';

interface StudioAdminModelsTabProps {
  templates: RosaryTemplate[];
  inventory: AdminInventorySummary[];
  saving: boolean;
  onChangeTemplates: (next: RosaryTemplate[]) => void;
  onSave: () => void;
}

export function StudioAdminModelsTab({
  templates,
  inventory,
  saving,
  onChangeTemplates,
  onSave,
}: StudioAdminModelsTabProps) {
  const [expandedMaterialTplId, setExpandedMaterialTplId] = useState<string | null>(null);
  const [materialSearch, setMaterialSearch] = useState('');

  const updateTpl = (id: string, patch: Partial<RosaryTemplate>) => {
    onChangeTemplates(templates.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const moveTemplate = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= templates.length) return;
    const copy = [...templates];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeTemplates(copy);
  };

  const createFromPreset = (patch?: Partial<RosaryTemplate>) => {
    const novo: RosaryTemplate = {
      id: 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      name: patch?.name || 'Novo Modelo',
      subtitle: patch?.subtitle || '5 Mistérios · Personalizável',
      category: patch?.category || 'Terços',
      description: patch?.description || '',
      decadesCount: patch?.decadesCount ?? 5,
      avePerDecade: patch?.avePerDecade ?? 10,
      stemAveCount: patch?.stemAveCount ?? 3,
      stemPaiCount: patch?.stemPaiCount ?? 2,
      includeSpacers: Boolean(patch?.includeSpacers),
      cordMetersPerUnit: patch?.cordMetersPerUnit ?? 1.8,
      estimatedMinutes: patch?.estimatedMinutes ?? 45,
      constructionMode: patch?.constructionMode || 'chain',
      lossPercent: 3,
      allowClientPhoto: true,
      enabled: true,
      createdAt: new Date().toISOString(),
    };
    onChangeTemplates([...templates, novo]);
  };

  const duplicateTemplate = (tpl: RosaryTemplate) => {
    onChangeTemplates([
      ...templates,
      {
        ...tpl,
        id: 'tpl_' + Date.now(),
        name: `${tpl.name} (Cópia)`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
  };

  const deleteTemplate = (id: string) => {
    if (templates.length <= 1) return;
    onChangeTemplates(templates.filter((t) => t.id !== id));
  };

  const filteredInv = inventory.filter((row) => {
    const q = materialSearch.trim().toLowerCase();
    if (!q) return true;
    return row.name.toLowerCase().includes(q) || row.code.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <Card padding="md" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--fg)]">Modelos Estruturais do Studio 2D</h2>
            <p className="text-xs text-[var(--fg-muted)] mt-0.5">
              Defina quantidades de contas, montagem padrão, tempo de produção, perdas, etapas editáveis e insumos permitidos.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => createFromPreset()}
            className="shrink-0 min-h-[40px]"
          >
            Novo Modelo
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--border-subtle)] text-[11px]">
          <span className="font-semibold text-[var(--fg-muted)] mr-1">Estruturas rápidas:</span>
          {STRUCTURAL_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => createFromPreset(preset.patch)}
              className="min-h-[30px] px-3 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] text-[var(--fg-secondary)] font-semibold transition-colors cursor-pointer"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {templates.map((tpl, idx) => {
          const totalAves = tpl.decadesCount * tpl.avePerDecade + tpl.stemAveCount;
          const totalPais = Math.max(0, tpl.decadesCount - 1) + tpl.stemPaiCount;
          const totalBeads = totalAves + totalPais;
          const isExpanded = expandedMaterialTplId === tpl.id;

          return (
            <Card key={tpl.id} padding="md" className="space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    type="text"
                    value={tpl.name}
                    onChange={(e) => updateTpl(tpl.id, { name: e.target.value })}
                    className="w-full font-bold text-sm sm:text-base text-[var(--fg)] bg-transparent border-b border-transparent focus:border-[var(--primary)] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={tpl.enabled !== false ? 'success' : 'neutral'} size="sm">
                      {tpl.enabled !== false ? 'Publicado' : 'Oculto'}
                    </Badge>
                    <Badge variant="neutral" size="sm">
                      {totalBeads} contas ({totalAves} AM · {totalPais} PN)
                    </Badge>
                    <Badge variant="info" size="sm">
                      {tpl.estimatedMinutes || 45} min
                    </Badge>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveTemplate(idx, -1)}
                    disabled={idx === 0}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--surface-hover)] disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                    title="Subir"
                    aria-label="Mover modelo para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveTemplate(idx, 1)}
                    disabled={idx === templates.length - 1}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--surface-hover)] disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                    title="Descer"
                    aria-label="Mover modelo para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateTemplate(tpl)}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--surface-hover)] inline-flex items-center justify-center cursor-pointer"
                    title="Duplicar"
                    aria-label="Duplicar modelo"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTemplate(tpl.id)}
                    disabled={templates.length <= 1}
                    className="w-8 h-8 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30 inline-flex items-center justify-center cursor-pointer"
                    title="Excluir"
                    aria-label="Excluir modelo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Meta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Categoria</label>
                  <input
                    type="text"
                    value={tpl.category || 'Terços'}
                    onChange={(e) => updateTpl(tpl.id, { category: e.target.value })}
                    className={inputCompactClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Montagem padrão</label>
                  <select
                    value={tpl.constructionMode || 'chain'}
                    onChange={(e) =>
                      updateTpl(tpl.id, { constructionMode: e.target.value as 'wired' | 'chain' | 'cord' })
                    }
                    className={inputCompactClass}
                  >
                    <option value="chain">Corrente</option>
                    <option value="wired">Aramado</option>
                    <option value="cord">Cordão</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Subtítulo</label>
                  <input
                    type="text"
                    value={tpl.subtitle || ''}
                    onChange={(e) => updateTpl(tpl.id, { subtitle: e.target.value })}
                    placeholder="Ex: 5 Mistérios · 59 Contas"
                    className={inputCompactClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Descrição</label>
                  <input
                    type="text"
                    value={tpl.description || ''}
                    onChange={(e) => updateTpl(tpl.id, { description: e.target.value })}
                    placeholder="Uso indicado ou detalhe do modelo"
                    className={inputCompactClass}
                  />
                </div>
              </div>

              {/* Geometry */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Dezenas / Grupos</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tpl.decadesCount}
                    onChange={(e) => updateTpl(tpl.id, { decadesCount: Math.max(1, Number(e.target.value) || 1) })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Ave / Grupo</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={tpl.avePerDecade}
                    onChange={(e) => updateTpl(tpl.id, { avePerDecade: Math.max(1, Number(e.target.value) || 1) })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Ave na haste</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={tpl.stemAveCount}
                    onChange={(e) => updateTpl(tpl.id, { stemAveCount: Math.max(0, Number(e.target.value) || 0) })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Pai na haste</label>
                  <input
                    type="number"
                    min={0}
                    max={2}
                    value={tpl.stemPaiCount}
                    onChange={(e) => updateTpl(tpl.id, { stemPaiCount: Math.min(2, Math.max(0, Number(e.target.value) || 0)) })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
              </div>

              {/* Costing parameters */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Fio (m)</label>
                  <input
                    type="number"
                    step={0.1}
                    min={0.2}
                    value={tpl.cordMetersPerUnit}
                    onChange={(e) => updateTpl(tpl.id, { cordMetersPerUnit: Number(e.target.value) || 1.8 })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Tempo (min)</label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    value={tpl.estimatedMinutes || 45}
                    onChange={(e) => updateTpl(tpl.id, { estimatedMinutes: Math.max(5, Number(e.target.value) || 45) })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">Perda (%)</label>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={40}
                    value={tpl.lossPercent ?? 3}
                    onChange={(e) => updateTpl(tpl.id, { lossPercent: Number(e.target.value) || 0 })}
                    className={`${inputCompactClass} font-mono`}
                  />
                </div>
              </div>

              {/* Editable roles */}
              <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                <span className="block text-[11px] font-semibold text-[var(--fg-muted)]">
                  Etapas editáveis (nenhuma marcada = todas liberadas)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ROLES.map((r) => {
                    const isChecked = (tpl.editableRoles || []).includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          const cur = tpl.editableRoles || [];
                          const next = cur.includes(r.id)
                            ? cur.filter((x) => x !== r.id)
                            : [...cur, r.id];
                          updateTpl(tpl.id, { editableRoles: next.length > 0 ? next : undefined });
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          isChecked
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-ink)]'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg-muted)]'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Flags + material restriction */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={tpl.enabled !== false}
                      onChange={(e) => updateTpl(tpl.id, { enabled: e.target.checked })}
                    />
                    Publicar
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(tpl.includeSpacers)}
                      onChange={(e) => updateTpl(tpl.id, { includeSpacers: e.target.checked })}
                    />
                    Separadores
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                    <input
                      type="checkbox"
                      checked={tpl.allowClientPhoto !== false}
                      onChange={(e) => updateTpl(tpl.id, { allowClientPhoto: e.target.checked })}
                    />
                    Permitir foto
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMaterialSearch('');
                    setExpandedMaterialTplId(isExpanded ? null : tpl.id);
                  }}
                  className="text-[11.5px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  {isExpanded
                    ? 'Fechar insumos'
                    : `Insumos permitidos (${tpl.allowedMaterialIds?.length || 'Todos'})`}
                </button>
              </div>

              {isExpanded && (
                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] space-y-2.5 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="w-3.5 h-3.5 text-[var(--fg-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={materialSearch}
                        onChange={(e) => setMaterialSearch(e.target.value)}
                        placeholder="Filtrar insumo…"
                        className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] text-xs"
                      />
                    </div>
                    {tpl.allowedMaterialIds && tpl.allowedMaterialIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => updateTpl(tpl.id, { allowedMaterialIds: undefined })}
                        className="text-[var(--primary)] font-semibold hover:underline cursor-pointer shrink-0"
                      >
                        Liberar todos
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                    {filteredInv.map((invRow) => {
                      const checked = tpl.allowedMaterialIds?.includes(invRow.id) ?? false;
                      return (
                        <label
                          key={invRow.id}
                          className="inline-flex items-center gap-1.5 cursor-pointer truncate py-0.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const cur = tpl.allowedMaterialIds || [];
                              const next = cur.includes(invRow.id)
                                ? cur.filter((id) => id !== invRow.id)
                                : [...cur, invRow.id];
                              updateTpl(tpl.id, {
                                allowedMaterialIds: next.length > 0 ? next : undefined,
                              });
                            }}
                          />
                          <span className="truncate">{invRow.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <div className="sticky bottom-4 z-20 flex justify-end">
        <Button
          variant="primary"
          isLoading={saving}
          leftIcon={<Save className="w-4 h-4" />}
          onClick={onSave}
          className="min-h-[44px] shadow-[var(--shadow-elevated)]"
        >
          Salvar e Sincronizar Modelos
        </Button>
      </div>
    </div>
  );
}
