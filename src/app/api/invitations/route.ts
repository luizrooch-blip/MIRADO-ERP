import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '../../../lib/supabase/admin';
import {
  isResendConfigured,
  sendTransactionalEmail,
  translateSupabaseEmailError,
} from '../../../lib/email/resend';
import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  saveDb,
  writeAuditLog,
} from '../../../lib/server/erp-backend';
import { isUuid } from '../../../lib/stripe/service';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = new Set(['admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer']);

const ROLE_LABELS_PT: Record<string, string> = {
  admin: 'Administrador',
  manager: 'Gestor de Ateliê',
  seller: 'Comercial / Vendas',
  artisan: 'Artesão / Produção',
  stockist: 'Estoquista',
  viewer: 'Visualizador',
};

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function resolveBaseUrl(request: Request): string {
  const origin = request.headers.get('origin');
  if (origin && origin.startsWith('http')) {
    return origin.replace(/\/$/, '');
  }
  const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || 'http';
  if (forwardedHost) {
    return `${proto}://${forwardedHost}`.replace(/\/$/, '');
  }
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export async function GET(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
    if (errorResponse) return errorResponse;
    const permError = checkPermission(user, 'team', 'view', ['ADMIN']);
    if (permError) return permError;

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      const localInvites = (db.teamInvitations || [])
        .filter((inv: any) => inv.tenant_id === tenantId)
        .map(({ token_hash: _hidden, ...safe }: any) => safe)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)));
      const localMembers = db.users
        .filter((u: any) => u.isDeleted !== true && (u.tenantId === tenantId || !u.tenantId))
        .map((u: any) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: String(u.role || 'viewer').toLowerCase(),
          roleLabel: u.roleLabel || u.role,
          isOwner: Boolean(u.isOwner),
          isActive: u.isActive !== false,
        }));
      return Response.json({ invitations: localInvites, members: localMembers, source: 'local' });
    }

    const [{ data, error }, { data: profiles, error: profError }] = await Promise.all([
      supabase
        .from('invitations')
        .select('id, tenant_id, atelier_id, email, role, expires_at, accepted_at, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false }),
      supabase
        .from('profiles')
        .select('id, name, email, role, role_label, is_owner, is_active, created_at')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: true }),
    ]);

    if (error) {
      console.error('[api/invitations] Erro ao listar convites no Supabase:', error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }
    if (profError) {
      console.error('[api/invitations] Erro ao listar profiles no Supabase:', profError.message);
    }

    const members = (profiles || []).map((p: any) => ({
      id: p.id,
      name: p.name || p.email?.split('@')[0] || 'Colaborador',
      email: p.email,
      role: String(p.role || 'viewer').toLowerCase(),
      roleLabel: p.role_label || ROLE_LABELS_PT[String(p.role || '').toLowerCase()] || p.role,
      isOwner: Boolean(p.is_owner),
      isActive: p.is_active !== false,
    }));

    return Response.json({ invitations: data || [], members, source: 'supabase' });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao listar convites.' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
    if (errorResponse) return errorResponse;
    const permError = checkPermission(user, 'team', 'create', ['ADMIN']);
    if (permError) return permError;
    const subError = await checkSubscriptionAccessAsync(db, tenantId);
    if (subError) return subError;

    const body = await request.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    const role = ALLOWED_ROLES.has(body.role) ? String(body.role) : 'viewer';
    const roleLabel = ROLE_LABELS_PT[role] || role;
    const tenantRecord = db.tenants.find((t: any) => t.id === tenantId);
    const companyName = String(
      body.companyName || tenantRecord?.nomeFantasia || tenantRecord?.name || 'MIRADO'
    ).trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400 });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const now = new Date().toISOString();
    const baseUrl = resolveBaseUrl(request);
    const inviteLink = `${baseUrl}/convite?token=${rawToken}`;

    const supabase = createSupabaseAdminClient();
    let savedInvitation: any = null;
    let source: 'supabase' | 'local' = 'local';

    if (supabase) {
      // Prevent duplicating an already-active member of this workspace
      const { data: existingMember } = await supabase
        .from('profiles')
        .select('id, is_active')
        .eq('tenant_id', tenantId)
        .ilike('email', email)
        .eq('is_active', true)
        .maybeSingle();

      if (existingMember?.id) {
        return Response.json(
          { error: 'Este e-mail já faz parte da equipe ativa deste ambiente.' },
          { status: 409 }
        );
      }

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
        const upsertTenant: Record<string, any> = {
          id: tenantId,
          name: companyName,
          slug: `${baseSlug}-${uniqueSuffix}`,
          status: 'trial',
          plan_id: 'basic',
        };
        if (user.isOwner && isUuid(user.id)) {
          upsertTenant.owner_id = user.id;
        }
        const { error: tenantError } = await supabase
          .from('tenants')
          .upsert(upsertTenant, { onConflict: 'id', ignoreDuplicates: true });

        if (tenantError) {
          console.error('[api/invitations] Erro ao sincronizar tenant:', tenantError.message);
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
          atelier_id: null,
          email,
          role,
          token_hash: tokenHash,
          invited_by: isUuid(user.id) ? user.id : null,
          expires_at: expiresAt,
        })
        .select('id, tenant_id, atelier_id, email, role, expires_at, accepted_at, created_at')
        .single();

      if (error) {
        console.error('[api/invitations] Erro ao gravar convite:', error.message);
        return Response.json({ error: error.message }, { status: 500 });
      }
      savedInvitation = data;
      source = 'supabase';
    } else {
      const localRecord = {
        id: 'inv_' + Date.now() + Math.random().toString(36).slice(2, 6),
        tenant_id: tenantId,
        atelier_id: null,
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
      if (!saveDb(db)) {
        return Response.json(
          { error: 'Supabase não configurado no servidor e o sistema de arquivos é somente leitura.' },
          { status: 503 }
        );
      }
      const { token_hash: _hidden, ...safe } = localRecord;
      savedInvitation = safe;
    }

    // E-mail delivery: uses Supabase Auth built-in email by default (without custom SMTP).
    // Custom Resend delivery is attempted only when explicitly enabled (isResendConfigured() === true).
    let emailDelivered = false;
    let emailProvider: 'resend' | 'supabase' | 'none' = 'none';
    let emailError: string | undefined;

    if (isResendConfigured()) {
      const resendRes = await sendTransactionalEmail({
        to: email,
        subject: `Convite para acessar ${companyName} no MIRADO`,
        html: `
          <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #1F1C18; max-width: 520px; margin: 0 auto; padding: 28px; background: #FAF7F2; border-radius: 20px; border: 1px solid #EAE0CF;">
            <h2 style="margin: 0 0 10px; font-size: 20px;">Você foi convidado para ${companyName}</h2>
            <p style="color: #5D5348; font-size: 14px; line-height: 1.6; margin: 0 0 20px;">
              Olá! Você recebeu um convite para acessar o sistema de gestão <strong>${companyName}</strong> com o perfil <strong>${roleLabel}</strong>. Clique no botão abaixo para definir sua senha e ativar seu acesso (válido por 7 dias).
            </p>
            <p style="margin: 24px 0;">
              <a href="${inviteLink}" style="display:inline-block;padding:12px 26px;border-radius:999px;background:#B88E4A;color:#fff;text-decoration:none;font-weight:700;font-size:14px;">
                Aceitar convite e criar acesso
              </a>
            </p>
            <p style="font-size:12px;color:#7A6E5F;word-break:break-all;">Ou copie este link no navegador:<br/>${inviteLink}</p>
            <p style="font-size:11px;color:#9A8F80;margin-top:20px;">Se você não esperava este convite, pode ignorar este e-mail com segurança.</p>
          </div>
        `,
      });

      if (resendRes.success && resendRes.provider === 'resend') {
        emailDelivered = true;
        emailProvider = 'resend';
      } else if (!resendRes.success) {
        emailError = resendRes.error;
        console.error('[api/invitations] Resend falhou:', resendRes.error);
      }
    }

    if (!emailDelivered && supabase) {
      const { error: supaInviteErr } = await supabase.auth.admin.inviteUserByEmail(email, {
        redirectTo: inviteLink,
        data: {
          name: email.split('@')[0],
          company_name: companyName,
          tenant_id: tenantId,
          role,
          role_label: roleLabel,
          is_invited: true,
        },
      });
      if (!supaInviteErr) {
        emailDelivered = true;
        emailProvider = 'supabase';
        emailError = undefined;
      } else {
        const friendlySupaErr = translateSupabaseEmailError(supaInviteErr.message);
        console.warn('[api/invitations] Supabase inviteUserByEmail aviso:', supaInviteErr.message);
        emailError = emailError
          ? `Resend: ${emailError} | Supabase: ${friendlySupaErr}`
          : friendlySupaErr;
      }
    }

    writeAuditLog(
      db,
      user.email,
      'Convite enviado',
      `Convite criado para ${email} (perfil: ${role}, banco: ${source}, e-mail: ${emailDelivered ? emailProvider : 'não entregue'}).`,
      tenantId
    );

    return Response.json(
      {
        invitation: savedInvitation,
        inviteLink,
        source,
        emailDelivered,
        emailProvider,
        emailError: emailDelivered ? undefined : emailError,
      },
      { status: 201 }
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar convite.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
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
        .eq('tenant_id', tenantId)
        .is('accepted_at', null);
      if (error) {
        return Response.json({ error: error.message }, { status: 500 });
      }
      if (!count) {
        return Response.json({ error: 'Convite pendente não encontrado neste ambiente.' }, { status: 404 });
      }
    } else {
      const idx = (db.teamInvitations || []).findIndex(
        (inv: any) => inv.id === id && inv.tenant_id === tenantId
      );
      if (idx === -1) {
        return Response.json({ error: 'Convite não encontrado neste ambiente.' }, { status: 404 });
      }
      db.teamInvitations.splice(idx, 1);
      if (!saveDb(db)) {
        return Response.json(
          { error: 'Supabase não configurado no servidor e o sistema de arquivos é somente leitura.' },
          { status: 503 }
        );
      }
    }

    writeAuditLog(db, user.email, 'Convite revogado', `Convite ${id} revogado.`, tenantId);
    return Response.json({ deleted: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao revogar convite.' },
      { status: 500 }
    );
  }
}
