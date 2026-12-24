import crypto from 'node:crypto';
import { createSupabaseAdminClient } from '../../../lib/supabase/admin';
import { sendTransactionalEmail } from '../../../lib/email/resend';

const ALLOWED_ROLES = new Set(['admin', 'manager', 'seller', 'artisan', 'stockist', 'viewer']);

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tenantId = searchParams.get('tenantId')?.trim();
    if (!tenantId) {
      return Response.json({ error: 'tenantId é obrigatório.' }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return Response.json({ invitations: [], source: 'unconfigured' });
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
    const body = await request.json();
    const tenantId = String(body.tenantId || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const role = ALLOWED_ROLES.has(body.role) ? body.role : 'viewer';
    const atelierId = body.atelierId ? String(body.atelierId).trim() : null;
    const companyName = String(body.companyName || 'MIRADO').trim();

    if (!tenantId || !email || !email.includes('@')) {
      return Response.json(
        { error: 'Informe tenantId e um e-mail válido.' },
        { status: 400 }
      );
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return Response.json(
        { error: 'Supabase não configurado no servidor (SUPABASE_SERVICE_ROLE_KEY).' },
        { status: 503 }
      );
    }

    // Garante que o tenant exista em public.tenants (evita erro invitations_tenant_id_fkey
    // quando a organização foi criada localmente antes de sincronizar com o Supabase).
    const { data: existingTenant } = await supabase
      .from('tenants')
      .select('id')
      .eq('id', tenantId)
      .maybeSingle();

    if (!existingTenant) {
      const baseSlug = companyName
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
          { error: `Não foi possível sincronizar a empresa no banco: ${tenantError.message}` },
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

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
    const inviteLink = `${baseUrl}/convite?token=${rawToken}`;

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

    return Response.json({ invitation: data, inviteLink }, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao criar convite.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id')?.trim();
    if (!id) {
      return Response.json({ error: 'id é obrigatório.' }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
    if (!supabase) {
      return Response.json({ error: 'Supabase não configurado no servidor.' }, { status: 503 });
    }

    const { error } = await supabase.from('invitations').delete().eq('id', id);
    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ deleted: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Erro ao revogar convite.' },
      { status: 500 }
    );
  }
}
