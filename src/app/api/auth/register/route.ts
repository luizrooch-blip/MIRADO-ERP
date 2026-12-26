import { getDb, hashPassword, saveDb, signJwt, writeAuditLog } from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import { sendTransactionalEmail } from '../../../../lib/email/resend';
import { trialStartedEmailTemplate } from '../../../../lib/email/templates';
import type { BillingCycle } from '../../../../domain/types/auth';

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const { name, email, password, companyName, planId, billingCycle } = body;

  if (!name || !email || !password) {
    return Response.json(
      { error: 'Validation', message: 'Nome, e-mail e senha são obrigatórios.' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const cleanEmail = String(email).trim().toLowerCase();
  const existingUser = db.users.find((u) => u.email && u.email.toLowerCase() === cleanEmail);
  if (existingUser) {
    return Response.json(
      { error: 'Conflict', message: 'Já existe um usuário cadastrado com este e-mail.' },
      { status: 409 }
    );
  }

  const now = new Date();
  const trialRegistry = db.trialRegistry || [];
  const trialAlreadyUsed = trialRegistry.some(
    (entry) => entry.identityKey === cleanEmail || entry.email.toLowerCase() === cleanEmail
  );

  const resolvedCycle: BillingCycle = VALID_CYCLES.has(billingCycle) ? billingCycle : 'monthly';
  const tenantSlug =
    String(companyName || name)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '-')
      .slice(0, 30) || 'atelie';
  const newTenantId = 'tenant_' + tenantSlug + '_' + Date.now().toString(36);
  const newTenant = {
    id: newTenantId,
    name: companyName || `${name} Ateliê`,
    slug: tenantSlug,
    document: '',
    razaoSocial: companyName || `${name} Ateliê`,
    nomeFantasia: companyName || `${name} Ateliê`,
    email: cleanEmail,
    phone: '',
    address: '',
    primaryColor: '#B88E4A',
    planId: planId || 'basic',
    status: trialAlreadyUsed ? 'suspended' : 'trial',
    ownerId: '',
    createdAt: now.toISOString(),
  };

  const newUser = {
    id: 'u_' + Date.now(),
    username: cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9]/g, '_'),
    name,
    email: cleanEmail,
    password: hashPassword(password),
    role: 'ADMIN',
    isOwner: true,
    tenantId: newTenantId,
    photo: '',
    preferences: { theme: 'light', language: 'pt-BR' },
    createdAt: now.toISOString(),
  };

  // Start automatic 20-day free trial (no immediate payment required)
  // Anti-abuse: if email already consumed a trial before, do not restart a free trial.
  const baseSub = BillingService.createTrialSubscription(newTenantId, newUser.id, now);
  const newSubscription = trialAlreadyUsed
    ? {
        ...baseSub,
        billingCycle: resolvedCycle,
        status: 'expired' as const,
        canonicalStatus: 'TRIAL_EXPIRED' as const,
        currentPeriodEnd: now.toISOString(),
        trialEndsAt: now.toISOString(),
        trialUsed: true,
      }
    : {
        ...baseSub,
        billingCycle: resolvedCycle,
      };

  newTenant.ownerId = newUser.id;
  db.tenants.push(newTenant);
  db.users.push(newUser);
  db.subscriptions.push(newSubscription);

  if (!trialAlreadyUsed) {
    db.trialRegistry = [
      ...trialRegistry,
      {
        identityKey: cleanEmail,
        email: cleanEmail,
        userId: newUser.id,
        tenantId: newTenantId,
        startedAt: now.toISOString(),
      },
    ];
  }

  await saveDb(db);

  // Sync trial state & anti-abuse eligibility to Supabase when configured
  const supabaseAdmin = createSupabaseAdminClient();
  if (supabaseAdmin) {
    try {
      await supabaseAdmin.from('tenants').upsert(
        {
          id: newTenantId,
          name: newTenant.name,
          slug: newTenant.slug,
          email: cleanEmail,
          status: trialAlreadyUsed ? 'suspended' : 'trial',
        },
        { onConflict: 'id' }
      );
      await supabaseAdmin.from('subscriptions').upsert(
        {
          tenant_id: newTenantId,
          plan_id: 'basic',
          status: newSubscription.status,
          canonical_status: newSubscription.canonicalStatus,
          billing_cycle: newSubscription.billingCycle,
          price_brl: 0,
          current_period_start: newSubscription.currentPeriodStart,
          current_period_end: newSubscription.currentPeriodEnd,
          trial_started_at: trialAlreadyUsed ? null : newSubscription.trialStartedAt,
          trial_ends_at: trialAlreadyUsed ? null : newSubscription.trialEndsAt,
          trial_used: true,
        },
        { onConflict: 'tenant_id' }
      );
      if (!trialAlreadyUsed) {
        await supabaseAdmin.from('trial_eligibility').upsert(
          {
            identity_key: cleanEmail,
            email: cleanEmail,
            tenant_id: newTenantId,
            started_at: now.toISOString(),
          },
          { onConflict: 'identity_key' }
        );
      }
    } catch {
      // Do not block signup if Supabase migration 008 is still pending
    }
  }

  // Send 20-day free trial welcome email via Resend
  if (!trialAlreadyUsed && newSubscription.trialEndsAt) {
    try {
      const appUrl = (
        request.headers.get('origin') ||
        process.env.NEXT_PUBLIC_APP_URL ||
        'http://localhost:3000'
      ).replace(/\/$/, '');
      const tpl = trialStartedEmailTemplate({
        name,
        atelierName: newTenant.name,
        trialEndsDate: new Date(newSubscription.trialEndsAt).toLocaleDateString('pt-BR'),
        appUrl,
      });
      await sendTransactionalEmail({
        to: cleanEmail,
        subject: tpl.subject,
        html: tpl.html,
      });
    } catch {
      // Email transport errors must not break registration
    }
  }

  await writeAuditLog(
    db,
    cleanEmail,
    trialAlreadyUsed ? 'Conta Criada (Sem Novo Trial)' : 'Trial de 20 Dias Iniciado',
    trialAlreadyUsed
      ? `Novo ateliê registrado: ${newTenant.name} (${newTenantId}). Elegibilidade de trial já utilizada.`
      : `Novo ateliê registrado: ${newTenant.name} (${newTenantId}). Trial gratuito de 20 dias ativo até ${newSubscription.trialEndsAt}.`,
    newTenantId
  );

  const payload = {
    id: newUser.id,
    name: newUser.name,
    username: newUser.username,
    email: newUser.email,
    role: newUser.role,
    isOwner: true,
    tenantId: newTenantId,
    activeTenantId: newTenantId,
  };

  return Response.json(
    {
      user: {
        ...payload,
        photo: '',
        preferences: newUser.preferences,
        createdAt: newUser.createdAt,
      },
      tenant: newTenant,
      subscription: newSubscription,
      trialStarted: !trialAlreadyUsed,
      trialAlreadyUsed,
      accessToken: signJwt(payload, 3600),
      refreshToken: signJwt({ id: newUser.id, tokenVersion: 1 }, 86400 * 7),
    },
    { status: 201 }
  );
}
