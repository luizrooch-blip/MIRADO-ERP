import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapAtelierRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('ateliers')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();
    if (error) return supabaseErrorResponse('ateliers:GET:id', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado.' }, { status: 404 });
    if (data.tenant_id !== tenantId) {
      return Response.json({ error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Este ateliê não pertence à sua organização.' }, { status: 403 });
    }
    return Response.json(mapAtelierRow(data));
  }

  const atelier = db.ateliers.find((a) => a.id === params.id);
  if (!atelier) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado.' }, { status: 404 });
  if (!matchesTenant(atelier, tenantId)) {
    return Response.json({ error: 'Isolamento Multi-Tenant', message: 'Acesso negado: Este ateliê não pertence à sua organização.' }, { status: 403 });
  }
  return Response.json(atelier);
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const updateData = { ...(await request.json().catch(() => ({}))) };
  const supabase = getSupabaseDb();

  if (supabase) {
    const patch: Record<string, any> = {};
    if (updateData.name !== undefined) patch.name = updateData.name;
    if (updateData.code !== undefined) patch.code = updateData.code;
    if (updateData.slug !== undefined) patch.slug = updateData.slug;
    if (updateData.address !== undefined) patch.address = updateData.address;
    if (updateData.phone !== undefined) patch.phone = updateData.phone;
    if (updateData.managerId !== undefined) patch.manager_id = updateData.managerId;
    if (Array.isArray(updateData.operatorIds)) patch.operator_ids = updateData.operatorIds;
    if (typeof updateData.isActive === 'boolean') patch.is_active = updateData.isActive;
    if (updateData.notes !== undefined) patch.notes = updateData.notes;

    const { data, error } = await supabase
      .from('ateliers')
      .update(patch)
      .eq('id', params.id)
      .eq('tenant_id', tenantId)
      .select('*')
      .maybeSingle();
    if (error) return supabaseErrorResponse('ateliers:PUT', error);
    if (!data) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

    await recordAuditLogAsync(db, user.email, 'Ateliê Atualizado', `Atualizado ateliê ${data.name}`, tenantId);
    return Response.json(mapAtelierRow(data));
  }

  const idx = db.ateliers.findIndex((a) => a.id === params.id && matchesTenant(a, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

  delete updateData.organizationId;
  db.ateliers[idx] = { ...db.ateliers[idx], ...updateData };
  saveDb(db);
  writeAuditLog(db, user.email, 'Ateliê Atualizado', `Atualizado ateliê ${db.ateliers[idx].name}`, tenantId);
  return Response.json(db.ateliers[idx]);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'delete', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const targetAtelierId = body?.targetAtelierId;
  const supabase = getSupabaseDb();

  if (supabase) {
    const { data: list, error: listErr } = await supabase
      .from('ateliers')
      .select('id, name, operator_ids')
      .eq('tenant_id', tenantId);
    if (listErr) return supabaseErrorResponse('ateliers:DELETE:list', listErr);

    if ((list || []).length <= 1) {
      return Response.json(
        { error: 'Operação Inválida', message: 'Não é permitido excluir o único ateliê operacional da organização.' },
        { status: 400 }
      );
    }

    const toDelete = (list || []).find((a: any) => a.id === params.id);
    if (!toDelete) {
      return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });
    }

    if (targetAtelierId && (list || []).some((a: any) => a.id === targetAtelierId)) {
      await supabase
        .from('profiles')
        .update({ atelier_id: targetAtelierId })
        .eq('tenant_id', tenantId)
        .eq('atelier_id', params.id);
    } else {
      await supabase
        .from('profiles')
        .update({ atelier_id: null })
        .eq('tenant_id', tenantId)
        .eq('atelier_id', params.id);
    }

    const { error: delErr } = await supabase
      .from('ateliers')
      .delete()
      .eq('id', params.id)
      .eq('tenant_id', tenantId);
    if (delErr) return supabaseErrorResponse('ateliers:DELETE', delErr);

    await recordAuditLogAsync(db, user.email, 'Ateliê Removido', `Removido ateliê ${toDelete.name}`, tenantId);
    return Response.json({ success: true, message: 'Ateliê removido com sucesso.' });
  }

  const currentAteliers = db.ateliers.filter((a) => matchesTenant(a, tenantId));
  if (currentAteliers.length <= 1) {
    return Response.json(
      { error: 'Operação Inválida', message: 'Não é permitido excluir o único ateliê operacional da organização.' },
      { status: 400 }
    );
  }

  const idx = db.ateliers.findIndex((a) => a.id === params.id && matchesTenant(a, tenantId));
  if (idx === -1) return Response.json({ error: 'Não encontrado', message: 'Ateliê não encontrado nesta organização.' }, { status: 404 });

  const deleted = db.ateliers.splice(idx, 1)[0];
  db.users.forEach((u) => {
    if (u.atelierId === params.id) {
      if (targetAtelierId && db.ateliers.some((a) => a.id === targetAtelierId && matchesTenant(a, tenantId))) {
        u.atelierId = targetAtelierId;
        u.atelierIds = [targetAtelierId];
        const targetAtl = db.ateliers.find((a) => a.id === targetAtelierId);
        if (targetAtl) {
          targetAtl.operatorIds = targetAtl.operatorIds || [];
          if (!targetAtl.operatorIds.includes(u.id)) targetAtl.operatorIds.push(u.id);
        }
      } else {
        u.atelierId = undefined;
        u.atelierIds = [];
      }
    }
  });

  saveDb(db);
  writeAuditLog(db, user.email, 'Ateliê Removido', `Removido ateliê ${deleted.name}`, tenantId);
  return Response.json({ success: true, message: 'Ateliê removido com sucesso.' });
}
