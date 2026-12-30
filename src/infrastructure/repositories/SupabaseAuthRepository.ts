import { IAuthRepository } from '../../domain/repositories/IAuthRepository';
import {
  AuthCredentials,
  RegisterData,
  AuthResponse,
  UserAccount,
  AuthSession,
  UserRole,
} from '../../domain/types/auth';
import { createSupabaseBrowserClient } from '../../lib/supabase/client';
import { translateSupabaseEmailError } from '../../lib/email/resend';
import { safeStorage } from '../../utils/storage';
import type { User, Session } from '@supabase/supabase-js';

function normalizeUserRole(rawRole?: string | null): UserRole {
  const lower = String(rawRole || 'admin').toLowerCase();
  if (lower === 'admin' || lower === 'administrador' || lower === 'super_admin') return 'admin';
  if (lower === 'moderator' || lower === 'manager' || lower === 'gerente') return 'moderator';
  return 'authenticated';
}

function mapSupabaseUser(
  supaUser: User,
  profile?: {
    tenant_id?: string | null;
    role?: string | null;
    role_label?: string | null;
    is_owner?: boolean | null;
    is_active?: boolean | null;
    name?: string | null;
    phone?: string | null;
    photo_url?: string | null;
    atelier_id?: string | null;
    rbac_preset?: string | null;
    rbac_matrix?: Record<string, Record<string, boolean>> | null;
  } | null
): UserAccount {
  const meta = (supaUser.user_metadata || {}) as Record<string, any>;
  const tenantId = profile?.tenant_id || meta.tenant_id || '';
  const isOwner = Boolean(profile?.is_owner === true);
  // Fail-closed: if profile is missing, never grant admin blindly from mutable user_metadata
  const role = normalizeUserRole(profile?.role || (isOwner ? 'admin' : 'viewer'));
  const roleLabel =
    profile?.role_label ||
    (isOwner ? 'Administrador' : role === 'admin' ? 'Administrador' : 'Colaborador');
  const hasMatrix =
    profile?.rbac_matrix &&
    typeof profile.rbac_matrix === 'object' &&
    Object.keys(profile.rbac_matrix).length > 0;

  return {
    id: supaUser.id,
    tenantId,
    activeTenantId: tenantId,
    email: supaUser.email || '',
    username: meta.username || (supaUser.email ? supaUser.email.split('@')[0] : 'usuario'),
    name: profile?.name || meta.name || meta.full_name || 'Usuário do Ateliê',
    role,
    roleLabel,
    isOwner,
    isAdmin: isOwner || role === 'admin',
    rbacPreset: profile?.rbac_preset || (isOwner ? 'admin' : undefined),
    rbacMatrix: hasMatrix ? (profile!.rbac_matrix as Record<string, Record<string, boolean>>) : undefined,
    phone: profile?.phone || meta.phone || supaUser.phone || '',
    photoUrl: profile?.photo_url || meta.avatar_url || meta.photo_url || '',
    companyName: meta.company_name || '',
    emailVerified: Boolean(supaUser.email_confirmed_at),
    twoFactorEnabled: false,
    createdAt: supaUser.created_at,
    lastLoginAt: supaUser.last_sign_in_at || supaUser.created_at || new Date().toISOString(),
  };
}

function mapSupabaseSession(supaSession: Session): AuthSession {
  const nowIso = new Date().toISOString();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Browser';
  return {
    id: supaSession.access_token.slice(-16),
    userId: supaSession.user.id,
    accessToken: supaSession.access_token,
    refreshToken: supaSession.refresh_token,
    expiresAt: supaSession.expires_at
      ? supaSession.expires_at * 1000
      : Date.now() + 3600 * 1000,
    createdAt: nowIso,
    updatedAt: nowIso,
    ipAddress: 'supabase-auth',
    userAgent: ua,
    device: ua.slice(0, 60),
    isCurrent: true,
  };
}

export function syncSupabaseSessionToStorage(
  user: UserAccount,
  supaSession: Session,
  dispatchEvent = true
): void {
  const tenantId = user.activeTenantId || user.tenantId || '';
  const isOwner = Boolean(user.isOwner === true);
  const isAdmin =
    isOwner ||
    user.role === 'admin' ||
    (user.roleLabel || '').toLowerCase().includes('admin');
  const m = user.rbacMatrix;

  safeStorage.setItem('as_jwt', supaSession.access_token);
  safeStorage.setItem('as_access_token', supaSession.access_token);
  if (supaSession.refresh_token) {
    safeStorage.setItem('as_refresh_token', supaSession.refresh_token);
  }
  if (tenantId) {
    safeStorage.setItem('as_active_tenant_id', tenantId);
  }
  safeStorage.setItem(
    'as_user',
    JSON.stringify({
      id: user.id,
      tenantId,
      activeTenantId: tenantId,
      username: user.username || user.name,
      name: user.name,
      email: user.email,
      role: user.roleLabel || user.role,
      isOwner,
      isAdmin,
      rbacPreset: user.rbacPreset,
      rbacMatrix: user.rbacMatrix,
      photoUrl: user.photoUrl,
      createdAt: user.createdAt,
      permissions: {
        dashboard: m ? Boolean(m.dashboard?.view) : true,
        inventory: m ? Boolean(m.inventory?.view) : isAdmin,
        purchases: m ? Boolean(m.purchases?.view) : isAdmin,
        products: m ? Boolean(m.products?.view) : isAdmin,
        pricing: m ? Boolean(m.pricing?.view) : isAdmin,
        clients: m ? Boolean(m.clients?.view) : isAdmin,
        quotes: m ? Boolean(m.quotes?.view) : isAdmin,
        orders: m ? Boolean(m.orders?.view) : isAdmin,
        production: m ? Boolean(m.production?.view) : isAdmin,
        financial: m ? Boolean(m.financial?.view) : isAdmin,
        settings: m ? Boolean(m.settings?.view) : isAdmin,
        subscription: isOwner,
        users: m ? Boolean(m.team?.view) : isAdmin,
      },
    })
  );

  if (dispatchEvent && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('as_auth_changed'));
  }
}

export function clearSupabaseSessionStorage(): void {
  safeStorage.removeItem('as_user');
  safeStorage.removeItem('as_jwt');
  safeStorage.removeItem('as_access_token');
  safeStorage.removeItem('as_refresh_token');
  safeStorage.removeItem('as_active_tenant_id');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('as_auth_changed'));
  }
}

/**
 * Supabase implementation of IAuthRepository (PostgreSQL + Supabase Auth + RLS).
 */
export class SupabaseAuthRepository implements IAuthRepository {
  private get client() {
    const client = createSupabaseBrowserClient();
    if (!client) {
      throw new Error('Supabase não está configurado nas variáveis de ambiente.');
    }
    return client;
  }

  private async resolveUserWithProfile(supaUser: User): Promise<UserAccount> {
    try {
      const { data: profile, error } = await this.client
        .from('profiles')
        .select(
          'tenant_id, role, role_label, is_owner, is_active, name, phone, photo_url, atelier_id, rbac_preset, rbac_matrix'
        )
        .eq('id', supaUser.id)
        .maybeSingle();

      if (error) {
        console.warn('[SupabaseAuth] Falha ao carregar profile:', error.message);
      }
      return mapSupabaseUser(supaUser, profile);
    } catch {
      return mapSupabaseUser(supaUser, null);
    }
  }

  async login(credentials: AuthCredentials): Promise<AuthResponse> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: credentials.emailOrUsername.trim(),
      password: credentials.password || '',
    });

    if (error || !data.user || !data.session) {
      return {
        success: false,
        error: error?.message || 'Credenciais inválidas no Supabase Auth.',
      };
    }

    const user = await this.resolveUserWithProfile(data.user);
    syncSupabaseSessionToStorage(user, data.session, true);

    return {
      success: true,
      user,
      session: mapSupabaseSession(data.session),
      activeTenantId: user.tenantId,
    };
  }

  async loginWithGoogle(googleTokenOrIntent?: string): Promise<AuthResponse> {
    const intent = googleTokenOrIntent === 'register' ? 'register' : 'login';
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/api/auth/callback?intent=${intent}`
        : undefined;

    const { error } = await this.client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true };
  }

  async register(data: RegisterData): Promise<AuthResponse> {
    if (!data.acceptTerms) {
      return { success: false, error: 'Você precisa aceitar os termos de uso para continuar.' };
    }

    // Unified atomic signup flow: creates Supabase Auth user + tenant + owner profile
    // + 20-day trial subscription + trial_eligibility + Stripe Customer + welcome email.
    try {
      const apiRes = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: data.name,
          email: data.email.trim().toLowerCase(),
          password: data.password || '',
          companyName: data.companyName || `${data.name} Ateliê`,
          phone: data.phone,
          planId: data.planId || 'basic',
          billingCycle: data.billingCycle || 'semiannual',
          startCheckout: Boolean(data.startCheckout),
        }),
      });
      const json = await apiRes.json().catch(() => ({}));
      if (!apiRes.ok) {
        return {
          success: false,
          error: json?.message || json?.error || 'Erro ao registrar conta no Supabase.',
        };
      }

      // Establish real Supabase SSR session + cookies immediately after server-side provisioning
      const { data: signInData, error: signInErr } = await this.client.auth.signInWithPassword({
        email: data.email.trim().toLowerCase(),
        password: data.password || '',
      });

      if (signInErr || !signInData.user || !signInData.session) {
        return {
          success: false,
          error: signInErr?.message || 'Conta criada! Faça login para iniciar sua sessão.',
        };
      }

      const user = await this.resolveUserWithProfile(signInData.user);
      syncSupabaseSessionToStorage(user, signInData.session, true);

      return {
        success: true,
        user,
        session: mapSupabaseSession(signInData.session),
        activeTenantId: user.tenantId,
        checkoutUrl: json?.checkoutUrl || null,
        checkoutProvider: json?.checkoutProvider,
        stripeClaimed: Boolean(json?.stripeClaimed),
        trialStarted: Boolean(json?.trialStarted),
        trialAlreadyUsed: Boolean(json?.trialAlreadyUsed),
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Erro ao conectar com o servidor de cadastro.',
      };
    }
  }

  async recoverPassword(email: string): Promise<{ success: boolean; message: string }> {
    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/reset-password`
        : undefined;

    const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });

    if (error) {
      return { success: false, message: translateSupabaseEmailError(error.message) };
    }

    return {
      success: true,
      message: `Se o e-mail ${email} estiver cadastrado, enviamos o link de recuperação.`,
    };
  }

  async resetPassword(_token: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true, message: 'Senha redefinida com sucesso.' };
  }

  async changePassword(_userId: string, _currentPass: string, newPass: string): Promise<{ success: boolean; message: string }> {
    const { error } = await this.client.auth.updateUser({ password: newPass });
    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true, message: 'Sua senha foi alterada com sucesso.' };
  }

  async confirmEmail(tokenOrCode: string): Promise<{ success: boolean; message: string }> {
    const { error } = await this.client.auth.verifyOtp({
      token_hash: tokenOrCode,
      type: 'email',
    });
    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true, message: 'E-mail confirmado com sucesso!' };
  }

  async resendVerificationEmail(email: string): Promise<{ success: boolean; message: string }> {
    const { error } = await this.client.auth.resend({
      type: 'signup',
      email: email.trim(),
    });
    if (error) {
      return { success: false, message: translateSupabaseEmailError(error.message) };
    }
    return { success: true, message: `Novo e-mail de confirmação enviado para ${email}.` };
  }

  async logout(): Promise<{ success: boolean }> {
    try {
      await this.client.auth.signOut();
    } finally {
      clearSupabaseSessionStorage();
    }
    return { success: true };
  }

  async refreshSession(refreshToken: string): Promise<AuthResponse> {
    const { data, error } = await this.client.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.user || !data.session) {
      return { success: false, error: error?.message || 'Sessão expirada' };
    }
    const user = await this.resolveUserWithProfile(data.user);
    syncSupabaseSessionToStorage(user, data.session, false);
    return {
      success: true,
      user,
      session: mapSupabaseSession(data.session),
      activeTenantId: user.tenantId,
    };
  }

  async getCurrentUser(): Promise<UserAccount | null> {
    const { data } = await this.client.auth.getUser();
    if (!data.user) return null;
    return this.resolveUserWithProfile(data.user);
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const { data } = await this.client.auth.getSession();
    if (!data.session) return null;
    const user = await this.resolveUserWithProfile(data.session.user);
    syncSupabaseSessionToStorage(user, data.session, false);
    return mapSupabaseSession(data.session);
  }
}
