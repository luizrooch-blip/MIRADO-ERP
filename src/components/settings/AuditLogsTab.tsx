'use client';

import React, { useMemo, useState } from 'react';
import { useDb } from '../../context/DbContext';
import { ScrollText, Search } from 'lucide-react';
import { Card, Badge, EmptyState } from '../ui';

export const AuditLogsTab: React.FC = () => {
  const { auditLogs } = useDb();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...auditLogs].sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );
    if (!q) return sorted;
    return sorted.filter(
      (log) =>
        String(log.action || '').toLowerCase().includes(q) ||
        String(log.user || '').toLowerCase().includes(q) ||
        String(log.module || '').toLowerCase().includes(q)
    );
  }, [auditLogs, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[var(--fg)]">Auditoria &amp; Histórico de Atividades</h3>
          <p className="text-xs text-[var(--fg-muted)] mt-0.5">
            Rastreabilidade das operações realizadas na organização ({auditLogs.length} registros).
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar ação, usuário ou módulo..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      <Card padding="md">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ScrollText size={24} />}
            title="Nenhum registro de auditoria encontrado"
            description={
              query
                ? 'Tente ajustar o termo de busca.'
                : 'As movimentações críticas do sistema serão registradas automaticamente aqui.'
            }
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] max-h-[520px] overflow-y-auto pr-1">
            {filtered.slice(0, 120).map((log) => (
              <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[var(--fg)]">{log.action}</span>
                    {log.module && <Badge variant="neutral">{log.module}</Badge>}
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="text-[11px] font-semibold text-[var(--fg-secondary)]">
                    {log.user || 'Sistema'}
                  </p>
                  <p className="text-[11px] font-mono text-[var(--fg-subtle)]">
                    {log.timestamp
                      ? new Date(log.timestamp).toLocaleString('pt-BR')
                      : '—'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
