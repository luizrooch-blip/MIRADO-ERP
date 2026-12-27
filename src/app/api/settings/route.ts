import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
} from '../../../lib/server/erp-backend';
import {
  getTenantSettingsAsync,
  recordAuditLogAsync,
  supabaseErrorResponse,
  updateTenantSettingsAsync,
} from '../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  return Response.json(await getTenantSettingsAsync(db, tenantId));
}

export async function PUT(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'settings', 'edit', ['ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const body = { ...(await request.json().catch(() => ({}))) };
  delete body.billingConfig;

  try {
    const updatedSettings = await updateTenantSettingsAsync(db, tenantId, body);
    await recordAuditLogAsync(
      db,
      user.email,
      'Configurações de Sistema atualizadas',
      'Identidade do ateliê e configurações monetárias/fiscais sincronizadas',
      tenantId
    );
    return Response.json(updatedSettings);
  } catch (err: any) {
    return supabaseErrorResponse('settings:PUT', err);
  }
}
