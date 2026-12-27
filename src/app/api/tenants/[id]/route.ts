import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  requireBillingOwner,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapTenantRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const [{ data: byId }, { data: bySlug }] = await Promise.all([
      supabase.from('tenants').select('*').eq('id', params.id).eq('is_deleted', false).maybeSingle(),
      supabase.from('tenants').select('*').eq('slug', params.id).eq('is_deleted', false).maybeSingle(),
    ]);
    const row = byId || bySlug;
    if (!row) return Response.json({ error: 'Organização não encontrada' }, { status: 404 });
    if (row.id !== tenantId) {
      return Response.json(
        { error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Você não possui autorização para acessar esta organização.' },
        { status: 403 }
      );
    }
    return Response.json(mapTenantRow(row));
  }

  const tenant = db.tenants.find((t) => t.id === params.id || t.slug === params.id);
  if (!tenant) return Response.json({ error: 'Organização não encontrada' }, { status: 404 });
  if (tenant.id !== tenantId) {
    return Response.json(
      { error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Você não possui autorização para acessar esta organização.' },
      { status: 403 }
    );
  }
  return Response.json(tenant);
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  if (params.id !== tenantId) {
    return Response.json(
      { error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Você não pode alterar outra organização.' },
      { status: 403 }
    );
  }

  const body = { ...(await request.json().catch(() => ({}))) };
  delete body.id;
  delete body.ownerId;
  delete body.owner_id;
  delete body.planId;
  delete body.plan_id;
  delete body.status;
  delete body.createdAt;
  delete body.isDeleted;

  const supabase = getSupabaseDb();
  if (supabase) {
    const patch: Record<string, any> = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.document !== undefined) patch.document = body.document;
    if (body.razaoSocial !== undefined) patch.razao_social = body.razaoSocial;
    if (body.nomeFantasia !== undefined) patch.nome_fantasia = body.nomeFantasia;
    if (body.email !== undefined) patch.email = body.email;
    if (body.phone !== undefined) patch.phone = body.phone;
    if (body.address !== undefined) patch.address = body.address;
    if (body.primaryColor !== undefined) patch.primary_color = body.primaryColor;
    if (body.settings && typeof body.settings === 'object') patch.settings = body.settings;

    const { data, error } = await supabase
      .from('tenants')
      .update(patch)
      .eq('id', tenantId)
      .eq('is_deleted', false)
      .select('*')
      .maybeSingle();
    if (error) return supabaseErrorResponse('tenants:PUT', error);
    if (!data) return Response.json({ error: 'Organização não encontrada' }, { status: 404 });

    await recordAuditLogAsync(db, user.email || 'admin', 'Organização Atualizada', `Atualizada unidade ${data.name}`, tenantId);
    return Response.json(mapTenantRow(data));
  }

  const idx = db.tenants.findIndex((t) => t.id === params.id);
  if (idx === -1) return Response.json({ error: 'Organização não encontrada' }, { status: 404 });

  db.tenants[idx] = { ...db.tenants[idx], ...body, id: params.id };
  saveDb(db);
  writeAuditLog(db, user.email || 'admin', 'Organização Atualizada', `Atualizada unidade ${db.tenants[idx].name}`, tenantId);
  return Response.json(db.tenants[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;

  if (params.id !== tenantId) {
    return Response.json(
      { error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Você não pode excluir outra organização.' },
      { status: 403 }
    );
  }

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: ownedTenants } = await supabase
      .from('tenants')
      .select('id, name')
      .eq('owner_id', user.id)
      .eq('is_deleted', false);
    if ((ownedTenants || []).length <= 1) {
      return Response.json({ error: 'Não é permitido excluir o único ateliê do sistema.' }, { status: 400 });
    }
    const { data, error } = await supabase
      .from('tenants')
      .update({ is_deleted: true, status: 'cancelled' })
      .eq('id', tenantId)
      .select('id, name')
      .maybeSingle();
    if (error) return supabaseErrorResponse('tenants:DELETE', error);
    if (data) {
      await recordAuditLogAsync(db, user.email || 'admin', 'Organização Arquivada', `Arquivada unidade ${data.name}`, tenantId);
    }
    return Response.json({ success: true });
  }

  if (db.tenants.length <= 1) {
    return Response.json({ error: 'Não é permitido excluir o único ateliê do sistema.' }, { status: 400 });
  }
  const idx = db.tenants.findIndex((t) => t.id === params.id);
  if (idx !== -1) {
    const deleted = db.tenants.splice(idx, 1)[0];
    saveDb(db);
    writeAuditLog(db, user.email || 'admin', 'Organização Removida', `Excluída unidade ${deleted.name}`, tenantId);
  }
  return Response.json({ success: true });
}
