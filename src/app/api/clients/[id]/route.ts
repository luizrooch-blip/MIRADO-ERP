import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  decryptField,
  encryptField,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapClientRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'clients', 'edit', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (body.type !== undefined) patch.type = body.type;
    if (body.name !== undefined) patch.name = body.name;
    if (body.email !== undefined) patch.email = body.email;
    if (body.cpf !== undefined) patch.cpf = body.cpf ? encryptField(body.cpf) : null;
    if (body.cnpj !== undefined) patch.cnpj = body.cnpj ? encryptField(body.cnpj) : null;
    if (body.phone !== undefined) patch.phone = body.phone ? encryptField(body.phone) : null;
    if (body.cpf !== undefined && (body.type || 'PF') === 'PF') patch.document = patch.cpf;
    if (body.cnpj !== undefined && body.type === 'PJ') patch.document = patch.cnpj;
    if (body.whatsapp !== undefined) patch.whatsapp = body.whatsapp;
    if (body.cep !== undefined) patch.cep = body.cep;
    if (body.street !== undefined) patch.street = body.street;
    if (body.number !== undefined) patch.number = body.number;
    if (body.complement !== undefined) patch.complement = body.complement;
    if (body.neighborhood !== undefined) patch.neighborhood = body.neighborhood;
    if (body.city !== undefined) patch.city = body.city;
    if (body.state !== undefined) patch.state = body.state;
    if (body.responsavel !== undefined) patch.responsavel = body.responsavel;
    if (body.nomeFantasia !== undefined) patch.nome_fantasia = body.nomeFantasia;
    if (body.notes !== undefined) patch.notes = body.notes;

    const { data, error } = await supabase
      .from('clients')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();

    if (error) return supabaseErrorResponse('clients:PUT', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Cliente não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Cliente atualizado', `Modificado cliente ${data.name}`, tenantId);
    return Response.json(mapClientRow(data));
  }

  const clientIdx = db.clients.findIndex((c) => c.id === params.id && matchesTenant(c, tenantId));
  if (clientIdx === -1) return Response.json({ error: 'Não encontrado', message: 'Cliente não encontrado nesta organização.' }, { status: 404 });

  const updateData = { ...body };
  delete updateData.tenantId;
  delete updateData.organizationId;
  delete updateData.id;
  if (updateData.cpf) updateData.cpf = encryptField(updateData.cpf);
  if (updateData.cnpj) updateData.cnpj = encryptField(updateData.cnpj);
  if (updateData.phone) updateData.phone = encryptField(updateData.phone);

  db.clients[clientIdx] = { ...db.clients[clientIdx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Cliente atualizado', `Modificado cliente ${db.clients[clientIdx].name}`, tenantId);

  return Response.json({
    ...db.clients[clientIdx],
    cpf: body.cpf || (db.clients[clientIdx].cpf ? decryptField(db.clients[clientIdx].cpf) : ''),
    cnpj: body.cnpj || (db.clients[clientIdx].cnpj ? decryptField(db.clients[clientIdx].cnpj) : ''),
    phone: body.phone || (db.clients[clientIdx].phone ? decryptField(db.clients[clientIdx].phone) : ''),
  });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'clients', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('clients')
      .update({ is_deleted: true })
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .select('id, name')
      .maybeSingle();

    if (error) return supabaseErrorResponse('clients:DELETE', error);
    if (!data) {
      return Response.json({ error: 'Não encontrado', message: 'Cliente não encontrado nesta organização.' }, { status: 404 });
    }

    await recordAuditLogAsync(db, user.email, 'Cliente deletado', `Arquivado cliente ${data.name}`, tenantId);
    return Response.json({ success: true, message: `Cliente ${data.name} removido com sucesso.` });
  }

  const clientIdx = db.clients.findIndex((c) => c.id === params.id && matchesTenant(c, tenantId));
  if (clientIdx === -1) return Response.json({ error: 'Não encontrado', message: 'Cliente não encontrado nesta organização.' }, { status: 404 });

  const clientName = db.clients[clientIdx].name;
  db.clients.splice(clientIdx, 1);
  saveDb(db);
  writeAuditLog(db, user.email, 'Cliente deletado', `Removido cliente ${clientName}`, tenantId);

  return Response.json({ success: true, message: `Cliente ${clientName} removido com sucesso.` });
}
