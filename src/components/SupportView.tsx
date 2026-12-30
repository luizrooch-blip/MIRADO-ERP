'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LifeBuoy,
  MessageSquarePlus,
  Send,
  Paperclip,
  CheckCircle2,
  Clock,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import type { SupportCategory, SupportStatus, SupportTicket } from '../types/erp';
import { useDb } from '../context/DbContext';
import { safeStorage } from '../utils/storage';
import { toast } from './Toast';
import { Badge, Button, Card, EmptyState, PageHeader } from './ui';

const CATEGORY_LABELS: Record<SupportCategory, string> = {
  tecnico: 'Problemas técnicos',
  duvidas: 'Dúvidas sobre funcionalidades',
  financeiro: 'Financeiro e assinaturas',
  estoque_compras: 'Estoque e compras',
  studio_2d: 'Studio 2D',
  orcamentos_pedidos: 'Orçamentos e pedidos',
  sugestoes: 'Sugestões de melhorias',
};

const STATUS_META: Record<SupportStatus, { label: string; variant: 'info' | 'warning' | 'success' | 'neutral' }> = {
  open: { label: 'Aberto', variant: 'info' },
  in_progress: { label: 'Em atendimento', variant: 'warning' },
  waiting_user: { label: 'Aguardando você', variant: 'warning' },
  resolved: { label: 'Resolvido', variant: 'success' },
  closed: { label: 'Encerrado', variant: 'neutral' },
};

export const SupportView: React.FC = () => {
  const { currentTenant, user } = useDb();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pending' | 'resolved' | 'all'>('pending');
  const [loading, setLoading] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);

  // New ticket form
  const [category, setCategory] = useState<SupportCategory>('duvidas');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<{ dataUrl: string; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replyFileRef = useRef<HTMLInputElement>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(currentTenant?.id ? { 'x-tenant-id': currentTenant.id } : {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [currentTenant?.id]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
      if (!token) {
        const raw = safeStorage.getItem(`mirado_support_${currentTenant?.id || 'default'}`);
        setTickets(raw ? JSON.parse(raw) : []);
        return;
      }
      const res = await fetch('/api/support/tickets', { headers: authHeaders(), cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setTickets(Array.isArray(data) ? data : []);
      }
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, [authHeaders, currentTenant?.id]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (filter === 'pending') return t.status !== 'resolved' && t.status !== 'closed';
      if (filter === 'resolved') return t.status === 'resolved' || t.status === 'closed';
      return true;
    });
  }, [tickets, filter]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) || filteredTickets[0] || null,
    [tickets, selectedId, filteredTickets]
  );

  const readFileAsDataUrl = (file: File, onReady: (dataUrl: string, name: string) => void) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error('Formato inválido', 'Envie apenas imagens PNG, JPEG ou WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Arquivo muito grande', 'O limite por imagem é 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onReady(reader.result, file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      toast.warning('Campos obrigatórios', 'Informe o assunto e descreva sua solicitação.');
      return;
    }
    setSubmitting(true);
    try {
      const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
      if (!token) {
        const nowIso = new Date().toISOString();
        const localTicket: SupportTicket = {
          id: `sup_${Date.now()}`,
          tenantId: currentTenant?.id || 'tenant_atelie_sagrado',
          ticketNumber: `SUP-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`,
          createdByName: user?.name || 'Gestor',
          category,
          subject: subject.trim(),
          status: 'open',
          priority: 'normal',
          unreadForTenant: 0,
          unreadForSupport: 1,
          lastMessageAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: [
            {
              id: `msg_${Date.now()}`,
              ticketId: `sup_${Date.now()}`,
              senderType: 'tenant_user',
              senderName: user?.name || 'Gestor',
              body: message.trim(),
              attachments: attachmentDataUrl
                ? [{ id: `att_${Date.now()}`, originalName: attachmentName, mimeType: 'image/png', sizeBytes: 0, dataUrl: attachmentDataUrl, createdAt: nowIso }]
                : [],
              createdAt: nowIso,
            },
          ],
        };
        const next = [localTicket, ...tickets];
        setTickets(next);
        safeStorage.setItem(`mirado_support_${currentTenant?.id || 'default'}`, JSON.stringify(next));
        setSelectedId(localTicket.id);
      } else {
        const res = await fetch('/api/support/tickets', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            category,
            subject: subject.trim(),
            message: message.trim(),
            attachmentDataUrl: attachmentDataUrl || undefined,
            attachmentName: attachmentName || undefined,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error('Erro ao abrir chamado', data?.message || 'Tente novamente em instantes.');
          return;
        }
        setTickets((prev) => [data, ...prev]);
        setSelectedId(data.id);
      }

      setSubject('');
      setMessage('');
      setAttachmentDataUrl(null);
      setAttachmentName('');
      setShowNewForm(false);
      setFilter('pending');
      toast.success('Solicitação enviada!', 'Nossa equipe recebeu seu chamado e responderá por aqui.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSubmitting(true);
    try {
      const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
      if (!token) {
        const nowIso = new Date().toISOString();
        const msg = {
          id: `msg_${Date.now()}`,
          ticketId: selectedTicket.id,
          senderType: 'tenant_user' as const,
          senderName: user?.name || 'Gestor',
          body: replyText.trim(),
          attachments: replyAttachment
            ? [{ id: `att_${Date.now()}`, originalName: replyAttachment.name, mimeType: 'image/png', sizeBytes: 0, dataUrl: replyAttachment.dataUrl, createdAt: nowIso }]
            : [],
          createdAt: nowIso,
        };
        const next = tickets.map((t) =>
          t.id === selectedTicket.id
            ? { ...t, messages: [...(t.messages || []), msg], lastMessageAt: nowIso }
            : t
        );
        setTickets(next);
        safeStorage.setItem(`mirado_support_${currentTenant?.id || 'default'}`, JSON.stringify(next));
      } else {
        const res = await fetch(`/api/support/tickets/${selectedTicket.id}/messages`, {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify({
            message: replyText.trim(),
            attachmentDataUrl: replyAttachment?.dataUrl,
            attachmentName: replyAttachment?.name,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          toast.error('Erro ao enviar mensagem', data?.message || 'Não foi possível enviar.');
          return;
        }
        setTickets((prev) =>
          prev.map((t) =>
            t.id === selectedTicket.id
              ? { ...t, messages: [...(t.messages || []), data], lastMessageAt: data.createdAt }
              : t
          )
        );
      }
      setReplyText('');
      setReplyAttachment(null);
      toast.success('Mensagem enviada', 'Registrada no histórico do atendimento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleResolved = async (ticket: SupportTicket) => {
    const nextStatus: SupportStatus = ticket.status === 'resolved' ? 'open' : 'resolved';
    const token = safeStorage.getItem('as_jwt') || safeStorage.getItem('as_access_token');
    if (token) {
      await fetch(`/api/support/tickets/${ticket.id}/messages`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      }).catch(() => {});
    }
    const next = tickets.map((t) => (t.id === ticket.id ? { ...t, status: nextStatus } : t));
    setTickets(next);
    if (!token) {
      safeStorage.setItem(`mirado_support_${currentTenant?.id || 'default'}`, JSON.stringify(next));
    }
    toast.success(
      nextStatus === 'resolved' ? 'Chamado resolvido' : 'Chamado reaberto',
      `${ticket.ticketNumber} atualizado.`
    );
  };

  return (
    <div className="space-y-5 font-sans">
      <PageHeader
        title="Central de Atendimento & Suporte"
        description={`Canal direto de suporte do ateliê ${currentTenant?.name || 'MIRADO'} — conversas privadas e isoladas por empresa.`}
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowNewForm(true)}
            leftIcon={<MessageSquarePlus size={15} />}
          >
            Nova Solicitação
          </Button>
        }
      />

      {showNewForm && (
        <Card padding="md" className="space-y-4 border-[var(--primary)]/35">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--fg)] flex items-center gap-2">
              <LifeBuoy size={16} className="text-[var(--primary)]" />
              Abrir Solicitação de Suporte
            </h3>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="p-1.5 rounded-lg text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
              aria-label="Fechar formulário"
            >
              <X size={16} />
            </button>
          </div>
          <form onSubmit={handleCreateTicket} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCategory)}
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                  Assunto
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ex: Dúvida ao converter orçamento do Studio 2D"
                  className="w-full px-3 py-2.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--fg-muted)] mb-1">
                Descrição / Mensagem
              </label>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Descreva o que aconteceu ou como podemos ajudar..."
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) readFileAsDataUrl(file, (url, name) => { setAttachmentDataUrl(url); setAttachmentName(name); });
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                  leftIcon={<Paperclip size={13} />}
                >
                  {attachmentName ? attachmentName : 'Anexar imagem (máx 2MB)'}
                </Button>
                {attachmentDataUrl && (
                  <button
                    type="button"
                    onClick={() => { setAttachmentDataUrl(null); setAttachmentName(''); }}
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>
              <Button type="submit" variant="primary" size="sm" disabled={submitting} leftIcon={<Send size={13} />}>
                {submitting ? 'Enviando...' : 'Enviar Solicitação'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card padding="sm" className="lg:col-span-4 space-y-3 h-fit">
          <div className="flex gap-1.5">
            {(
              [
                { id: 'pending', label: 'Pendentes' },
                { id: 'resolved', label: 'Resolvidas' },
                { id: 'all', label: 'Todas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--surface-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {loading && tickets.length === 0 ? (
              <p className="text-xs text-[var(--fg-muted)] text-center py-8">Carregando atendimentos...</p>
            ) : filteredTickets.length === 0 ? (
              <EmptyState
                icon={<LifeBuoy size={24} />}
                title="Sem solicitações aqui"
                description="Clique em Nova Solicitação para falar com o suporte."
              />
            ) : (
              filteredTickets.map((t) => {
                const st = STATUS_META[t.status] || STATUS_META.open;
                const active = selectedTicket?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[var(--primary-soft)] border-[var(--primary)]/45'
                        : 'bg-[var(--surface-subtle)] border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-[var(--fg-muted)]">
                        {t.ticketNumber}
                      </span>
                      <Badge variant={st.variant} size="xs">
                        {st.label}
                      </Badge>
                    </div>
                    <p className="text-xs font-bold text-[var(--fg)] line-clamp-1">{t.subject}</p>
                    <p className="text-[11px] text-[var(--fg-muted)]">{CATEGORY_LABELS[t.category] || t.category}</p>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <Card padding="none" className="lg:col-span-8 flex flex-col min-h-[460px] overflow-hidden">
          {!selectedTicket ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <EmptyState
                icon={<LifeBuoy size={28} />}
                title="Selecione ou abra um atendimento"
                description="Todo o histórico de mensagens, anexos e status fica salvo de forma privada para o seu ateliê."
                actionLabel="Nova Solicitação"
                onAction={() => setShowNewForm(true)}
              />
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] font-bold text-[var(--fg-muted)]">
                      {selectedTicket.ticketNumber}
                    </span>
                    <Badge variant={STATUS_META[selectedTicket.status]?.variant || 'info'} size="xs">
                      {STATUS_META[selectedTicket.status]?.label || selectedTicket.status}
                    </Badge>
                    <span className="text-[11px] text-[var(--fg-muted)]">
                      {CATEGORY_LABELS[selectedTicket.category] || selectedTicket.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[var(--fg)] mt-1 truncate">
                    {selectedTicket.subject}
                  </h3>
                </div>
                <Button
                  variant={selectedTicket.status === 'resolved' ? 'outline' : 'success'}
                  size="xs"
                  onClick={() => handleToggleResolved(selectedTicket)}
                  leftIcon={selectedTicket.status === 'resolved' ? <Clock size={13} /> : <CheckCircle2 size={13} />}
                >
                  {selectedTicket.status === 'resolved' ? 'Reabrir' : 'Marcar como Resolvido'}
                </Button>
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px] bg-[var(--surface-subtle)]/40">
                {(selectedTicket.messages || []).map((msg) => {
                  const isUser = msg.senderType === 'tenant_user';
                  return (
                    <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 border ${
                          isUser
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                            : 'bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px] opacity-80 font-semibold">
                          <span>{isUser ? msg.senderName : `Suporte MIRADO · ${msg.senderName}`}</span>
                          <span className="font-mono">
                            {new Date(msg.createdAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <div className="pt-1 space-y-1.5">
                            {msg.attachments.map((att) =>
                              att.dataUrl ? (
                                <img
                                  key={att.id}
                                  src={att.dataUrl}
                                  alt={att.originalName}
                                  className="max-h-44 rounded-xl border border-white/20 object-contain bg-white/90"
                                />
                              ) : (
                                <div key={att.id} className="inline-flex items-center gap-1.5 text-[11px] opacity-90">
                                  <ImageIcon size={12} /> {att.originalName}
                                </div>
                              )
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendReply} className="p-3 border-t border-[var(--border)] bg-[var(--surface)] flex flex-col gap-2">
                {replyAttachment && (
                  <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] text-xs">
                    <span className="truncate flex items-center gap-1.5">
                      <Paperclip size={12} /> {replyAttachment.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyAttachment(null)}
                      className="text-rose-500 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <input
                    ref={replyFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) readFileAsDataUrl(file, (dataUrl, name) => setReplyAttachment({ dataUrl, name }));
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => replyFileRef.current?.click()}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border)] flex items-center justify-center text-[var(--fg-muted)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
                    title="Anexar imagem"
                    aria-label="Anexar imagem"
                  >
                    <Paperclip size={16} />
                  </button>
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Escreva uma mensagem..."
                    className="flex-1 min-h-[44px] px-3.5 text-xs rounded-xl border border-[var(--input-border)] bg-[var(--input-bg)] text-[var(--fg)] focus:outline-none focus:border-[var(--primary)]"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={submitting || !replyText.trim()}
                    leftIcon={<Send size={14} />}
                    className="min-h-[44px]"
                  >
                    Enviar
                  </Button>
                </div>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
};
