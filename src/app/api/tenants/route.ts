import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  requireBillingOwner,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  mapTenantRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { isUuid } from '../../../lib/stripe/service';

export async function GET(request: Request) {
  const { user, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  const userTenant = user.activeTenantId || user.tenantId || '';
  const supabase = getSupabaseDb();

  if (supabase) {
    const [ownRes, memberRes] = await Promise.all([
      isUuid(user.id)
        ? supabase.from('tenants').select('*').eq('owner_id', user.id).eq('is_deleted', false)
        : Promise.resolve({ data: [] as any[], error: null }),
      userTenant
        ? supabase.from('tenants').select('*').eq('id', userTenant).eq('is_deleted', false)
        : Promise.resolve({ data: [] as any[], error: null }),
    ]);

    if (ownRes.error) return supabaseErrorResponse('tenants:GET:owned', ownRes.error);
    if (memberRes.error) return supabaseErrorResponse('tenants:GET:active', memberRes.error);

    const map = new Map<string, any>();
    [...(memberRes.data || []), ...(ownRes.data || [])].forEach((row: any) => {
      map.set(row.id, mapTenantRow(row));
    });
    return Response.json(Array.from(map.values()));
  }

  const ownedIds = db.tenants.filter((t) => t.ownerId === user.id).map((t) => t.id);
  const allowedIds = Array.from(
    new Set([userTenant, ...ownedIds, ...(user.tenants || []).map((t: any) => t.tenantId)].filter(Boolean))
  );
  return Response.json(db.tenants.filter((t) => allowedIds.includes(t.id) && t.isDeleted !== true));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const ownerError = requireBillingOwner(user, db, tenantId);
  if (ownerError) return ownerError;
  const roleError = checkPermission(user, 'settings', 'create', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  const { name, slug, document, razaoSocial, nomeFantasia, email, phone, address, primaryColor } = body;
  if (!name || !slug) {
    return Response.json({ error: 'Nome e slug são obrigatórios' }, { status: 400 });
  }

  const cleanSlug = String(slug).toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!cleanSlug) {
    return Response.json({ error: 'Identificador / Slug inválido.' }, { status: 400 });
  }

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data: exists } = await supabase.from('tenants').select('id').eq('slug', cleanSlug).maybeSingle();
    if (exists) {
      return Response.json({ error: 'Identificador / Slug já está em uso.' }, { status: 400 });
    }

    const newId = `tenant_${generateEntityId().replace(/-/g, '').slice(0, 16)}`;
    const settingsObj = {
      companyName: name,
      razaoSocial: razaoSocial || '',
      nomeFantasia: nomeFantasia || name,
      cnpj: document || '',
      address: address || '',
      email: email || '',
      phone: phone || '',
      primaryColor: primaryColor || '#B88E4A',
    };
    const { data, error } = await supabase
      .from('tenants')
      .insert({
        id: newId,
        name,
        slug: cleanSlug,
        document: document || '',
        razao_social: razaoSocial || '',
        nome_fantasia: nomeFantasia || name,
        email: email || '',
        phone: phone || '',
        address: address || '',
        primary_color: primaryColor || '#B88E4A',
        plan_id: 'basic',
        status: 'trial',
        ...(isUuid(user.id) ? { owner_id: user.id } : {}),
        settings: settingsObj,
      })
      .select('*')
      .single();
    if (error) return supabaseErrorResponse('tenants:POST', error);

    await recordAuditLogAsync(db, user.email || 'admin', 'Organização Criada', `Criada unidade ${data.name} (${data.slug})`, data.id);
    return Response.json(mapTenantRow(data), { status: 201 });
  }

  if (db.tenants.some((t) => t.slug === cleanSlug)) {
    return Response.json({ error: 'Identificador / Slug já está em uso ou é inválido.' }, { status: 400 });
  }

  const newTenant = {
    id: 'tenant_' + Date.now(),
    name,
    slug: cleanSlug,
    document: document || '',
    razaoSocial: razaoSocial || '',
    nomeFantasia: nomeFantasia || name,
    email: email || '',
    phone: phone || '',
    address: address || '',
    primaryColor: primaryColor || '#B88E4A',
    planId: 'basic',
    status: 'trial',
    ownerId: user.id,
    createdAt: new Date().toISOString(),
    settings: {
      companyName: name,
      razaoSocial: razaoSocial || '',
      nomeFantasia: nomeFantasia || name,
      cnpj: document || '',
      address: address || '',
      email: email || '',
      phone: phone || '',
      primaryColor: primaryColor || '#B88E4A',
    },
  };

  db.tenants.push(newTenant);
  saveDb(db);
  writeAuditLog(db, user.email || 'admin', 'Organização Criada', `Criada unidade ${newTenant.name} (${newTenant.slug})`, newTenant.id);
  return Response.json(newTenant, { status: 201 });
}
