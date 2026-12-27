import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
} from '../../../../../lib/server/erp-backend';
import {
  getTenantPaymentConfigAsync,
  recordAuditLogAsync,
  supabaseErrorResponse,
  updateTenantPaymentConfigAsync,
} from '../../../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const permError = checkPermission(user, 'financial', 'view', ['ADMIN']);
  if (permError) return permError;
  return Response.json(await getTenantPaymentConfigAsync(db, tenantId));
}

export async function PUT(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = await request.json().catch(() => ({}));
  try {
    const updated = await updateTenantPaymentConfigAsync(db, tenantId, body);
    await recordAuditLogAsync(db, user.email, 'Gateway Configurado', `Atualizada integração: ${updated.gateway}`, tenantId);
    return Response.json(updated);
  } catch (err: any) {
    return supabaseErrorResponse('gateway:config:PUT', err);
  }
}
