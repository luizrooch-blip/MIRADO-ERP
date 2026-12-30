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
  mapQuoteRow,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../lib/server/erp-supabase';
import { getPlanById } from '../../../domain/billing/plans';
import { getCurrentMonthLocalIso, getTodayLocalIso } from '../../../utils/date';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const supabase = getSupabaseDb();
  if (supabase) {
    const { data, error } = await supabase
      .from('quotes')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false });
    if (error) return supabaseErrorResponse('quotes:GET', error);
    return Response.json((data || []).map(mapQuoteRow));
  }

  return Response.json(db.quotes.filter((q) => matchesTenant(q, tenantId)));
}

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'quotes', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const orgSub = db.subscriptions.find((s) => s.organizationId === tenantId);
  const plan = getPlanById(orgSub?.planId || 'basic');
  const maxQuotes = plan.limits.maxQuotesPerMonth;
  const currentMonth = getCurrentMonthLocalIso();

  const body = await request.json().catch(() => ({}));
  const { clientId, clientName, items, subtotal, discount, shipping, total, status, date, validUntil, notes } = body;
  const quoteDate = date || getTodayLocalIso();
  const supabase = getSupabaseDb();

  if (supabase) {
    if (maxQuotes !== -1 && maxQuotes < 9999) {
      const { data: monthRows, error: cntErr } = await supabase
        .from('quotes')
        .select('id, date, created_at')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false);
      if (cntErr) return supabaseErrorResponse('quotes:POST:count', cntErr);
      const countThisMonth = (monthRows || []).filter((q: any) =>
        String(q.date || q.created_at || '').startsWith(currentMonth)
      ).length;
      if (countThisMonth >= maxQuotes) {
        return Response.json(
          {
            error: 'Limite Mensal Atingido',
            message: `Limite mensal de orçamentos atingido (${countThisMonth}/${maxQuotes}).`,
          },
          { status: 429 }
        );
      }
    }

    const { count: totalQuotes } = await supabase
      .from('quotes')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);
    const quoteNumber = body.quoteNumber || `ORC-${quoteDate.slice(0, 4)}-${String((totalQuotes || 0) + 1).padStart(4, '0')}`;

    const { data, error } = await supabase
      .from('quotes')
      .insert({
        id: generateEntityId(),
        tenant_id: tenantId,
        quote_number: quoteNumber,
        client_id: clientId || null,
        client_name: clientName || 'Cliente',
        items: Array.isArray(items) ? items : [],
        subtotal: Number(subtotal) || 0,
        discount: Number(discount) || 0,
        shipping: Number(shipping) || 0,
        total: Number(total) || 0,
        status: status || 'pending',
        date: quoteDate,
        valid_until: validUntil || null,
        notes: notes || null,
        source: body.source || null,
        studio_creation_id: body.studioCreationId || null,
        studio_share_slug: body.studioShareSlug || null,
        studio_request_id: body.studioRequestId || null,
        studio_request_code: body.studioRequestCode || null,
        cost_snapshot: body.costSnapshot || null,
        ...(body.productionDays !== undefined ? { production_days: Number(body.productionDays) || null } : {}),
        ...(body.snapshot !== undefined ? { snapshot: body.snapshot } : {}),
      })
      .select('*')
      .single();
    if (error) return supabaseErrorResponse('quotes:POST', error);

    await recordAuditLogAsync(db, user.email, 'Orçamento gerado', `Criado orçamento ${quoteNumber} para ${clientName || 'Cliente'} na unidade ${tenantId}`, tenantId);
    return Response.json(mapQuoteRow(data), { status: 201 });
  }

  if (maxQuotes !== -1 && maxQuotes < 9999) {
    const countThisMonth = db.quotes.filter(
      (q) => matchesTenant(q, tenantId) && (q.date || q.createdAt || '').startsWith(currentMonth)
    ).length;
    if (countThisMonth >= maxQuotes) {
      return Response.json(
        {
          error: 'Limite Mensal Atingido',
          message: `Limite mensal de orçamentos atingido (${countThisMonth}/${maxQuotes}). Para continuar operando sem interrupções, consulte os planos disponíveis.`,
        },
        { status: 429 }
      );
    }
  }

  const newQuote = {
    id: 'q' + Date.now(),
    tenantId,
    quoteNumber: body.quoteNumber || `ORC-${quoteDate.slice(0, 4)}-${String(db.quotes.filter((q) => matchesTenant(q, tenantId)).length + 1).padStart(4, '0')}`,
    clientId,
    clientName,
    items: items || [],
    subtotal: Number(subtotal) || 0,
    discount: Number(discount) || 0,
    shipping: Number(shipping) || 0,
    total: Number(total) || 0,
    status: status || 'pending',
    date: quoteDate,
    validUntil: validUntil || undefined,
    notes: notes || undefined,
    source: body.source || undefined,
    studioCreationId: body.studioCreationId || undefined,
    studioShareSlug: body.studioShareSlug || undefined,
    studioRequestId: body.studioRequestId || undefined,
    studioRequestCode: body.studioRequestCode || undefined,
    costSnapshot: body.costSnapshot || undefined,
    productionDays: body.productionDays !== undefined ? Number(body.productionDays) || undefined : undefined,
    snapshot: body.snapshot || undefined,
    createdAt: new Date().toISOString(),
  };

  db.quotes.push(newQuote);
  saveDb(db);
  writeAuditLog(db, user.email, 'Orçamento gerado', `Criado orçamento para ${clientName} na unidade ${tenantId}`, tenantId);
  return Response.json(newQuote, { status: 201 });
}
