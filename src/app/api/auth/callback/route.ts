import { cookies } from 'next/headers';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '../../../../lib/supabase/server';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { ensureAndLinkStripeCustomerForAccount } from '../../../../lib/stripe/service';
import { buildRbacPresetMatrix, type RbacPresetId } from '../../../../domain/types/rbac';

export const dynamic = 'force-dynamic';

function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext || typeof rawNext !== 'string') return '/';
  const trimmed = rawNext.trim();
  // Allow only relative single-slash paths (block //evil.com, /\evil.com, http://, etc.)
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }
  return trimmed;
}

function mapRoleToPreset(role: string): { preset: RbacPresetId; label: string } {
  switch (String(role || '').toLowerCase()) {
    case 'admin':
      return { preset: 'admin', label: 'Administrador' };
    case 'manager':
      return { preset: 'manager', label: 'Gestor de Ateliê' };
    case 'seller':
      return { preset: 'commercial', label: 'Comercial / Vendas' };
    case 'stockist':
      return { preset: 'stockist', label: 'Estoquista' };
    case 'artisan':
      return { preset: 'production', label: 'Artesão / Produção' };
    default:
      return { preset: 'custom', label: 'Visualizador' };
  }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const otpType = requestUrl.searchParams.get('type') as EmailOtpType | null;
  const rawNext = requestUrl.searchParams.get('next');
  const next = sanitizeNextPath(
    rawNext || (otpType === 'recovery' ? '/reset-password' : null)
  );
  const intent = requestUrl.searchParams.get('intent') || 'login';

  if (tokenHash && otpType && !code) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      const { error } = await supabase.auth.verifyOtp({
        type: otpType,
        token_hash: tokenHash,
      });
      if (error) {
        const errMode = otpType === 'recovery' ? 'recover' : 'login';
        return Response.redirect(
          new URL(`/auth?mode=${errMode}&error_code=otp_expired`, requestUrl.origin)
        );
      }
      return Response.redirect(new URL(next, requestUrl.origin));
    } catch {
      return Response.redirect(
        new URL('/auth?mode=login&auth_error=callback_failed', requestUrl.origin)
      );
    }
  }

  if (code) {
    try {
      const cookieStore = await cookies();
      const supabase = createSupabaseServerClient(cookieStore);
      const { data: exchangeData, error: exchangeErr } =
        await supabase.auth.exchangeCodeForSession(code);

      if (exchangeErr || !exchangeData?.user) {
        console.error('[auth/callback] Falha ao trocar código OAuth:', exchangeErr?.message);
        return Response.redirect(
          new URL('/auth?mode=login&auth_error=callback_failed', requestUrl.origin)
        );
      }

      const authUser = exchangeData.user;
      const email = String(authUser.email || '').trim().toLowerCase();
      const supabaseAdmin = createSupabaseAdminClient();

      if (supabaseAdmin && email) {
        // 1. Check if this user has a valid pending invitation (auto-accept and bind to invited workspace)
        const { data: pendingInvite } = await supabaseAdmin
          .from('invitations')
          .select('id, tenant_id, atelier_id, role, expires_at, accepted_at')
          .ilike('email', email)
          .is('accepted_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        // Check existing profile (if created by trigger during this exact OAuth attempt, created_at is very recent)
        const { data: profile } = await supabaseAdmin
          .from('profiles')
          .select('id, tenant_id, role, is_active, is_owner, created_at')
          .eq('id', authUser.id)
          .maybeSingle();

        const userCreatedMs = new Date(authUser.created_at || 0).getTime();
        const isBrandNewUser =
          Number.isFinite(userCreatedMs) && Date.now() - userCreatedMs < 90_000;

        if (pendingInvite) {
          const oldTenantId = profile?.tenant_id;
          const { preset, label } = mapRoleToPreset(pendingInvite.role);
          const rbacMatrix = buildRbacPresetMatrix(preset);
          const roleLower = String(pendingInvite.role || 'viewer').toLowerCase();
          const name =
            (authUser.user_metadata?.name as string) ||
            (authUser.user_metadata?.full_name as string) ||
            email.split('@')[0];

          const { error: profErr } = await supabaseAdmin.from('profiles').upsert(
            {
              id: authUser.id,
              email,
              name,
              tenant_id: pendingInvite.tenant_id,
              atelier_id: pendingInvite.atelier_id || null,
              role: roleLower,
              role_label: label,
              is_owner: false,
              is_active: true,
              rbac_preset: preset,
              rbac_matrix: rbacMatrix,
            },
            { onConflict: 'id' }
          );
          if (profErr) {
            console.error('[auth/callback] Erro ao vincular colaborador convidado:', profErr.message);
          }

          const { error: invErr } = await supabaseAdmin
            .from('invitations')
            .update({ accepted_at: new Date().toISOString() })
            .eq('id', pendingInvite.id)
            .is('accepted_at', null);
          if (invErr) {
            console.error('[auth/callback] Erro ao marcar convite aceito:', invErr.message);
          }

          // Clean up any orphan tenant auto-created by trigger for this brand-new invited Google account
          if (isBrandNewUser && oldTenantId && oldTenantId !== pendingInvite.tenant_id) {
            await supabaseAdmin.from('subscriptions').delete().eq('tenant_id', oldTenantId);
            await supabaseAdmin.from('trial_eligibility').delete().eq('tenant_id', oldTenantId);
            await supabaseAdmin.from('tenants').delete().eq('id', oldTenantId);
          }
        } else if (profile && profile.is_active === false) {
          await supabase.auth.signOut();
          return Response.redirect(
            new URL('/auth?mode=login&auth_error=account_suspended', requestUrl.origin)
          );
        } else if (intent === 'register' && isBrandNewUser && profile?.tenant_id) {
          // Brand-new Google OAuth owner signup: enforce admin RBAC matrix + correlate Stripe Customer
          await supabaseAdmin
            .from('profiles')
            .update({
              is_owner: true,
              role: 'admin',
              role_label: 'Administrador',
              rbac_preset: 'admin',
              rbac_matrix: buildRbacPresetMatrix('admin'),
            })
            .eq('id', authUser.id);

          await ensureAndLinkStripeCustomerForAccount({
            tenantId: profile.tenant_id,
            ownerUserId: authUser.id,
            email,
            name:
              (authUser.user_metadata?.company_name as string) ||
              (authUser.user_metadata?.full_name as string) ||
              `${email.split('@')[0]} Ateliê`,
          });
        } else if (intent === 'login' && isBrandNewUser) {
          // Verify whether email belongs to any registered tenant or profile already in the system
          const [{ data: existingOtherProfile }, { data: matchingTenant }] = await Promise.all([
            supabaseAdmin
              .from('profiles')
              .select('id')
              .ilike('email', email)
              .neq('id', authUser.id)
              .limit(1)
              .maybeSingle(),
            supabaseAdmin
              .from('tenants')
              .select('id')
              .ilike('email', email)
              .neq('owner_id', authUser.id)
              .limit(1)
              .maybeSingle(),
          ]);

          if (!existingOtherProfile && !matchingTenant) {
            // Unregistered Google email attempting to log in — revoke session and remove orphan trigger records
            const orphanTenantId = profile?.tenant_id;
            await supabase.auth.signOut();
            if (orphanTenantId) {
              await supabaseAdmin.from('subscriptions').delete().eq('tenant_id', orphanTenantId);
              await supabaseAdmin.from('trial_eligibility').delete().eq('tenant_id', orphanTenantId);
              await supabaseAdmin.from('profiles').delete().eq('id', authUser.id);
              await supabaseAdmin.from('tenants').delete().eq('id', orphanTenantId);
            }
            await supabaseAdmin.auth.admin.deleteUser(authUser.id);

            return Response.redirect(
              new URL(
                `/auth?mode=login&auth_error=google_email_not_registered&email=${encodeURIComponent(email)}`,
                requestUrl.origin
              )
            );
          }
        }
      }
    } catch (err) {
      console.error('[auth/callback] Exceção no callback OAuth:', err);
      return Response.redirect(
        new URL('/auth?mode=login&auth_error=callback_failed', requestUrl.origin)
      );
    }
  }

  return Response.redirect(new URL(next, requestUrl.origin));
}
