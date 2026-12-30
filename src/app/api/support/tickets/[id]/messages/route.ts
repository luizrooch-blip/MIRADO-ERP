import {
  authenticateRequestAsync,
  saveDb,
} from '../../../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  supabaseErrorResponse,
} from '../../../../../../lib/server/erp-supabase';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  validateBase64Upload,
} from '../../../../../../lib/security/fileValidation';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: ticketId } = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const messageBody = String(body.message || '').trim().slice(0, 4000);
  if (!messageBody) {
    return Response.json({ error: 'Validation', message: 'Digite uma mensagem.' }, { status: 400 });
  }

  let validatedAttachment: { dataUrl: string; mimeType: string; sizeBytes: number; originalName: string } | null = null;
  if (body.attachmentDataUrl) {
    const check = validateBase64Upload(String(body.attachmentDataUrl), {
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
      maxBytes: 2 * 1024 * 1024,
    });
    if (!check.ok) {
      return Response.json({ error: 'Validation', message: check.message || 'Anexo inválido.' }, { status: 400 });
    }
    validatedAttachment = {
      dataUrl: String(body.attachmentDataUrl),
      mimeType: check.mimeType || 'image/png',
      sizeBytes: check.byteLength || 0,
      originalName: String(body.attachmentName || 'anexo.png').slice(0, 80),
    };
  }

  const nowIso = new Date().toISOString();
  const msgId = generateEntityId();
  const senderName = user.name || user.email || 'Gestor do Ateliê';
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: ticket, error: findErr } = await supabase
      .from('support_tickets')
      .select('id, status, unread_for_support')
      .eq('id', ticketId)
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (findErr) return supabaseErrorResponse('support_messages:find', findErr);
    if (!ticket) {
      return Response.json({ error: 'Não encontrado', message: 'Chamado não encontrado neste ateliê.' }, { status: 404 });
    }

    const { error: mErr } = await supabase.from('support_messages').insert({
      id: msgId,
      tenant_id: tenantId,
      ticket_id: ticketId,
      sender_type: 'tenant_user',
      sender_id: user.id || null,
      sender_name: senderName,
      body: messageBody,
    });
    if (mErr) return supabaseErrorResponse('support_messages:POST', mErr);

    const attachments: any[] = [];
    if (validatedAttachment) {
      const attId = generateEntityId();
      await supabase.from('support_attachments').insert({
        id: attId,
        tenant_id: tenantId,
        ticket_id: ticketId,
        message_id: msgId,
        original_name: validatedAttachment.originalName,
        mime_type: validatedAttachment.mimeType,
        size_bytes: validatedAttachment.sizeBytes,
        data_url: validatedAttachment.dataUrl,
      });
      attachments.push({ id: attId, ...validatedAttachment, createdAt: nowIso });
    }

    await supabase
      .from('support_tickets')
      .update({
        last_message_at: nowIso,
        unread_for_support: Number(ticket.unread_for_support || 0) + 1,
        status: ticket.status === 'resolved' || ticket.status === 'closed' ? 'open' : ticket.status,
      })
      .eq('id', ticketId)
      .eq('tenant_id', tenantId);

    return Response.json(
      {
        id: msgId,
        ticketId,
        senderType: 'tenant_user',
        senderId: user.id,
        senderName,
        body: messageBody,
        attachments,
        createdAt: nowIso,
      },
      { status: 201 }
    );
  }

  const list = Array.isArray((db as any).supportTickets) ? (db as any).supportTickets : [];
  const target = list.find((t: any) => t.id === ticketId && t.tenantId === tenantId);
  if (!target) {
    return Response.json({ error: 'Não encontrado', message: 'Chamado não encontrado neste ateliê.' }, { status: 404 });
  }
  const msg = {
    id: msgId,
    ticketId,
    senderType: 'tenant_user',
    senderId: user.id,
    senderName,
    body: messageBody,
    attachments: validatedAttachment
      ? [{ id: generateEntityId(), ...validatedAttachment, createdAt: nowIso }]
      : [],
    createdAt: nowIso,
  };
  target.messages = [...(target.messages || []), msg];
  target.lastMessageAt = nowIso;
  target.unreadForSupport = Number(target.unreadForSupport || 0) + 1;
  saveDb(db);
  return Response.json(msg, { status: 201 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: ticketId } = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const allowedStatuses = new Set(['open', 'in_progress', 'waiting_user', 'resolved', 'closed']);
  const nextStatus = body.status && allowedStatuses.has(body.status) ? body.status : undefined;
  const nowIso = new Date().toISOString();

  const supabase = getSupabaseDb();
  if (supabase) {
    const patch: Record<string, any> = { updated_at: nowIso };
    if (nextStatus) {
      patch.status = nextStatus;
      if (nextStatus === 'resolved') patch.resolved_at = nowIso;
    }
    if (body.markRead) patch.unread_for_tenant = 0;

    const { data, error } = await supabase
      .from('support_tickets')
      .update(patch)
      .eq('id', ticketId)
      .eq('tenant_id', tenantId)
      .select('id, status, unread_for_tenant, resolved_at')
      .maybeSingle();
    if (error) return supabaseErrorResponse('support_tickets:PATCH', error);
    if (!data) return Response.json({ error: 'Não encontrado' }, { status: 404 });
    return Response.json(data);
  }

  const list = Array.isArray((db as any).supportTickets) ? (db as any).supportTickets : [];
  const target = list.find((t: any) => t.id === ticketId && t.tenantId === tenantId);
  if (!target) return Response.json({ error: 'Não encontrado' }, { status: 404 });
  if (nextStatus) {
    target.status = nextStatus;
    if (nextStatus === 'resolved') target.resolvedAt = nowIso;
  }
  if (body.markRead) target.unreadForTenant = 0;
  target.updatedAt = nowIso;
  saveDb(db);
  return Response.json(target);
}
