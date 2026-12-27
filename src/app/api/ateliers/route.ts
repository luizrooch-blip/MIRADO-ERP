import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  matchesTenant,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapAtelierRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { getPlanById } from '../../../domain/billing/plans';

export async function GET(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('ateliers')
      .select('*')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: true });
    if (error) return supabaseErrorResponse('ateliers:GET', error);
    return Response.json((data || []).map(mapAtelierRow));
  }

  return Response.json(db.ateliers.filter((a) => matchesTenant(a, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { name, code, address, phone, operatorIds, isActive, notes, managerId, slug } = body;
  if (!name) {
    return Response.json({ error: 'Validation', message: 'Nome do ateliê é obrigatório.' }, { status: 400 });
  }

  const orgSub = db.subscriptions.find((s) => s.organizationId === tenantId);
  const plan = getPlanById(orgSub?.planId || 'basic');
  const maxAteliers = plan.limits.maxAteliers;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { count, error: countErr } = await supabase
      .from('ateliers')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);
    if (countErr) return supabaseErrorResponse('ateliers:POST:count', countErr);

    const currentCount = count || 0;
    if (maxAteliers !== -1 && maxAteliers < 9999 && currentCount >= maxAteliers) {
      return Response.json(
        {
          error: 'Limite de Ateliês Atingido',
          message: `Limite atingido. O seu plano permite até ${maxAteliers} ateliês operacionais.`,
        },
        { status: 429 }
      );
    }

    const { data, error } = await supabase
      .from('ateliers')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        name: String(name).trim(),
        code: code || `ATL-0${currentCount + 1}`,
        slug: slug || null,
        address: address || '',
        phone: phone || '',
        manager_id: managerId || user.id,
        operator_ids: Array.isArray(operatorIds) ? operatorIds : [user.id],
        is_active: isActive !== false,
        notes: notes || '',
      })
      .select('*')
      .single();
    if (error) return supabaseErrorResponse('ateliers:POST', error);

    await recordAuditLogAsync(db, user.email, 'Ateliê Criado', `Criado ateliê ${data.name} na organização ${tenantId}`, tenantId);
    return Response.json(mapAtelierRow(data), { status: 201 });
  }

  const currentAteliers = db.ateliers.filter((a) => matchesTenant(a, tenantId));
  if (maxAteliers !== -1 && maxAteliers < 9999 && currentAteliers.length >= maxAteliers) {
    return Response.json(
      {
        error: 'Limite de Ateliês Atingido',
        message: `Limite atingido. O seu plano permite até ${maxAteliers} ateliês operacionais. Faça upgrade para expandir para mais unidades.`,
      },
      { status: 429 }
    );
  }

  const newAtelier = {
    id: body.id || 'atl_' + Date.now(),
    organizationId: tenantId,
    name,
    code: code || 'ATL-0' + (currentAteliers.length + 1),
    address: address || '',
    phone: phone || '',
    operatorIds: operatorIds || [user.id],
    isActive: isActive !== false,
    createdAt: new Date().toISOString(),
  };

  db.ateliers.push(newAtelier);
  saveDb(db);
  writeAuditLog(db, user.email, 'Ateliê Criado', `Criado ateliê ${name} na organização ${tenantId}`, tenantId);
  return Response.json(newAtelier, { status: 201 });
}
