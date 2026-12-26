import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '../../../lib/supabase/admin';
import { sendTransactionalEmail } from '../../../lib/email/resend';
import {
  authenticateRequest,
  checkPermission,
  checkSubscriptionAccess,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = new Set(['admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer']);

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function GET(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;
    const permError = checkPermission(user, 'team', 'view', ['ADMIN']);
    if (permError) return permError;

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      const localInvites = (db.teamInvitations || [])
        .filter((inv: any) => inv.tenant_id === tenantId)
        .map(({ token_hash: _hidden, ...safe }: any) => safe)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)));
      return Response.json({ invitations: localInvites, source: 'local' });
    }

    const { data, error } = await supabase
      .from('invitations')
      .select('id, tenant_id, atelier_id, email, role, expires_at, accepted_at, created_at')
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false });

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ invitations: data || [], source: 'supabase' });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar convites.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;
    const permError = checkPermission(user, 'team', 'create', ['ADMIN']);
    if (permError) return permError;
    const subError = await checkSubscriptionAccess(db, tenantId);
    if (subError) return subError;

    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    const role = ALLOWED_ROLES.has(body.role) ? String(body.role) : 'viewer';
    const atelierId = body.atelierId ? String(body.atelierId).trim() : null;
    const tenantRecord = db.tenants.find((t: any) => t.id === tenantId);
    const companyName = String(body.companyName || tenantRecord?.nomeFantasia || tenantRecord?.name || 'MIRADO').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400 });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const now = new Date().toISOString();
    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const inviteLink = `${baseUrl}/convite?token=${rawToken}`;

    const supabase = createSupabaseAdminClient();
    let savedInvitation: any = null;
    let source: 'supabase' | 'local' = 'local';

    if (supabase) {
      const { data: existingTenant } = await supabase
        .from('tenants')
        .select('id')
        .eq('id', tenantId)
        .maybeSingle();

      if (!existingTenant) {
        const baseSlug =
          companyName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'atelier';
        const uniqueSuffix = crypto.createHash('sha1').update(tenantId).digest('hex').slice(0, 8);
        const { error: tenantError } = await supabase
          .from('tenants')
          .upsert(
            {
              id: tenantId,
              name: companyName,
              slug: `${baseSlug}-${uniqueSuffix}`,
              status: 'active',
              plan_id: 'basic',
            },
            { onConflict: 'id', ignoreDuplicates: true }
          );

        if (tenantError) {
          return Response.json(
            { error: `Não foi possível sincronizar o ambiente no banco: ${tenantError.message}` },
            { status: 500 }
          );
        }
      }

      const { data, error } = await supabase
        .from('invitations')
        .insert({
          tenant_id: tenantId,
          atelier_id: atelierId,
          email,
          role,
          token_hash: tokenHash,
          expires_at: expiresAt,
        })
        .select('id, tenant_id, atelier_id, email, role, expires_at, accepted_at, created_at')
        .single();

      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }
      savedInvitation = data;
      source = 'supabase';
    } else {
      const localRecord = {
        id: 'inv_' + Date.now() + Math.random().toString(36).slice(2, 6),
        tenant_id: tenantId,
        atelier_id: atelierId,
        email,
        role,
        company_name: companyName,
        token_hash: tokenHash,
        expires_at: expiresAt,
        accepted_at: null,
        created_at: now,
      };
      db.teamInvitations = Array.isArray(db.teamInvitations) ? db.teamInvitations : [];
      db.teamInvitations.unshift(localRecord);
      await saveDb(db);
      const { token_hash: _hidden, ...safe } = localRecord;
      savedInvitation = safe;
    }

    await sendTransactionalEmail({
      to: email,
      subject: `Convite para acessar ${companyName} no MIRADO`,
      html: `
        <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #14161F; max-width: 520px; margin: 0 auto; padding: 24px;">
          <h2 style="margin: 0 0 8px;">Você foi convidado para ${companyName}</h2>
          <p style="color: #6B7280; font-size: 14px; line-height: 1.6;">
            Acesse o sistema com o perfil <strong>${role}</strong> usando o link seguro abaixo. Este convite expira em 7 dias.
          </p>
          <p style="margin: 24px 0;">
            <a href="${inviteLink}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#2D5BE3;color:#fff;text-decoration:none;font-weight:600;font-size:14px;">
              Aceitar convite
            </a>
          </p>
          <p style="font-size:12px;color:#9CA3AF;">Se você não esperava este convite, pode ignorar este e-mail.</p>
        </div>
      `,
    });

    await writeAuditLog(
      db,
      user.email,
      'Convite enviado',
      `Convite enviado para ${email} (perfil: ${role}, origem: ${source}).`,
      tenantId
    );

    return Response.json({ invitation: savedInvitation, inviteLink, source }, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar convite.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequest(request);
    if (errorResponse) return errorResponse;
    const permError = checkPermission(user, 'team', 'delete', ['ADMIN']);
    if (permError) return permError;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return Response.json({ error: 'id é obrigatório.' }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
    if (supabase) {
      const { error, count } = await supabase
        .from('invitations')
        .delete({ count: 'exact' })
        .eq('id', id)
        .eq('tenant_id', tenantId);
      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }
      if (!count) {
        return Response.json({ error: 'Convite não encontrado neste ambiente.' }, { status: 404 });
      }
    } else {
      const idx = (db.teamInvitations || []).findIndex(
        (inv: any) => inv.id === id && inv.tenant_id === tenantId
      );
      if (idx === -1) {
        return Response.json({ error: 'Convite não encontrado neste ambiente.' }, { status: 404 });
      }
      db.teamInvitations.splice(idx, 1);
      await saveDb(db);
    }

    await writeAuditLog(db, user.email, 'Convite revogado', `Convite ${id} revogado.`, tenantId);
    return Response.json({ deleted: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao revogar convite.' },
      { status: 500 }
    );
  }
}
