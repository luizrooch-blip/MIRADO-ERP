import {
  authenticateRequestAsync,
  saveDb,
} from '../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  validateBase64Upload,
} from '../../../../lib/security/fileValidation';

const VALID_CATEGORIES = new Set([
  'tecnico',
  'duvidas',
  'financeiro',
  'estoque_compras',
  'studio_2d',
  'orcamentos_pedidos',
  'sugestoes',
]);

function mapTicketRow(row: any) {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    ticketNumber: row.ticket_number,
    createdById: row.created_by_id || undefined,
    createdByName: row.created_by_name || 'Usuário',
    createdByEmail: row.created_by_email || undefined,
    category: row.category,
    subject: row.subject,
    status: row.status,
    priority: row.priority || 'normal',
    unreadForTenant: Number(row.unread_for_tenant || 0),
    unreadForSupport: Number(row.unread_for_support || 0),
    lastMessageAt: row.last_message_at || row.created_at,
    resolvedAt: row.resolved_at || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    messages: Array.isArray(row.support_messages)
      ? row.support_messages
          .map((m: any) => ({
            id: m.id,
            ticketId: m.ticket_id,
            senderType: m.sender_type,
            senderId: m.sender_id || undefined,
            senderName: m.sender_name,
            body: m.body,
            createdAt: m.created_at,
            attachments: Array.isArray(m.support_attachments)
              ? m.support_attachments.map((a: any) => ({
                  id: a.id,
                  originalName: a.original_name,
                  mimeType: a.mime_type,
                  sizeBytes: Number(a.size_bytes || 0),
                  dataUrl: a.data_url || undefined,
                  storagePath: a.storage_path || undefined,
                  createdAt: a.created_at,
                }))
              : [],
          }))
          .sort((a: any, b: any) => String(a.createdAt).localeCompare(String(b.createdAt)))
      : undefined,
  };
}

export async function GET(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*, support_messages(*, support_attachments(*))')
      .eq('tenant_id', tenantId)
      .order('last_message_at', { ascending: false })
      .limit(100);
    if (error) return supabaseErrorResponse('support_tickets:GET', error);
    return Response.json((data || []).map(mapTicketRow));
  }

  const list = Array.isArray((db as any).supportTickets)
    ? (db as any).supportTickets.filter((t: any) => t.tenantId === tenantId)
    : [];
  return Response.json(list);
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const body = await request.json().catch(() => ({}));
  const category = String(body.category || 'duvidas');
  const subject = String(body.subject || '').trim().slice(0, 140);
  const messageBody = String(body.message || '').trim().slice(0, 4000);
  const priority = ['low', 'normal', 'high', 'urgent'].includes(body.priority) ? body.priority : 'normal';

  if (!VALID_CATEGORIES.has(category)) {
    return Response.json({ error: 'Validation', message: 'Categoria de suporte inválida.' }, { status: 400 });
  }
  if (!subject || !messageBody) {
    return Response.json({ error: 'Validation', message: 'Informe assunto e mensagem para abrir a solicitação.' }, { status: 400 });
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
  const ticketId = generateEntityId();
  const msgId = generateEntityId();
  const ticketNumber = `SUP-${nowIso.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;
  const senderName = user.name || user.email || 'Gestor do Ateliê';

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: ticketRow, error: tErr } = await supabase
      .from('support_tickets')
      .insert({
        id: ticketId,
        tenant_id: tenantId,
        ticket_number: ticketNumber,
        created_by_id: user.id || null,
        created_by_name: senderName,
        created_by_email: user.email || null,
        category,
        subject,
        status: 'open',
        priority,
        unread_for_tenant: 0,
        unread_for_support: 1,
        last_message_at: nowIso,
      })
      .select('*')
      .single();
    if (tErr) return supabaseErrorResponse('support_tickets:POST', tErr);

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

    return Response.json(
      {
        ...mapTicketRow(ticketRow),
        messages: [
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
        ],
      },
      { status: 201 }
    );
  }

  const ticket = {
    id: ticketId,
    tenantId,
    ticketNumber,
    createdById: user.id,
    createdByName: senderName,
    createdByEmail: user.email,
    category,
    subject,
    status: 'open',
    priority,
    unreadForTenant: 0,
    unreadForSupport: 1,
    lastMessageAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
    messages: [
      {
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
      },
    ],
  };

  if (!Array.isArray((db as any).supportTickets)) (db as any).supportTickets = [];
  (db as any).supportTickets.unshift(ticket);
  saveDb(db);
  return Response.json(ticket, { status: 201 });
}
