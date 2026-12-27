import { cookies } from 'next/headers';
import { authenticateRequestAsync, writeAuditLog } from '../../../../lib/server/erp-backend';
import { isSupabaseConfigured } from '../../../../lib/supabase/client';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;

  if (isSupabaseConfigured()) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      await supabase.auth.signOut();
    } catch {
      // non-fatal signOut error
    }
  }

  writeAuditLog(db, user.email, 'Logout efetuado', 'Encerramento formal de sessão.', tenantId);
  return Response.json({ success: true, message: 'Sessão encerrada com sucesso.' });
}
