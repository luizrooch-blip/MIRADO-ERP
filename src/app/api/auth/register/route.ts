import {
  getDb,
  hashPassword,
  saveDb,
  signJwt,
  validatePasswordPolicy,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import { BillingService } from '../../../../domain/billing/BillingService';
import { buildRbacPresetMatrix } from '../../../../domain/types/rbac';
import { createSupabaseAdminClient } from '../../../../lib/supabase/admin';
import {
  createStripeCheckoutSession,
  ensureAndLinkStripeCustomerForAccount,
  findAndClaimStripeSubscriptionByEmail,
  syncSubscriptionToSupabase,
} from '../../../../lib/stripe/service';
import { sendTransactionalEmail } from '../../../../lib/email/resend';
import { trialStartedEmailTemplate } from '../../../../lib/email/templates';
import type { BillingCycle } from '../../../../domain/types/auth';

const VALID_CYCLES = new Set<BillingCycle>(['monthly', 'quarterly', 'semiannual', 'annual']);

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const { name, email, password, companyName, planId, billingCycle, phone, startCheckout } = body;

  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanName || cleanName.length < 2 || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return Response.json(
      { error: 'Validation', message: 'Informe um nome válido e um e-mail válido.' },
      { status: 400 }
    );
  }

  const pwdCheck = validatePasswordPolicy(password);
  if (!pwdCheck.valid) {
    return Response.json(
      { error: 'Validation', message: pwdCheck.message },
      { status: 400 }
    );
  }

  const db = getDb();
  const now = new Date();
  const resolvedCycle: BillingCycle = VALID_CYCLES.has(billingCycle) ? billingCycle : 'monthly';
  const resolvedPlanId = String(planId || 'basic');
  const resolvedCompanyName = String(companyName || `${cleanName} Ateliê`).trim();
  const tenantBaseSlug =
    resolvedCompanyName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 30) || 'atelie';
  const uniqueSuffix = Date.now().toString(36);
  const tenantSlug = `${tenantBaseSlug}-${uniqueSuffix}`;
  const newTenantId = `tenant_${tenantBaseSlug}_${uniqueSuffix}`;

  const supabaseAdmin = createSupabaseAdminClient();
  let trialAlreadyUsed = (db.trialRegistry || []).some(
    (entry) => entry.identityKey === cleanEmail || entry.email.toLowerCase() === cleanEmail
  );

  let createdUserId = 'u_' + Date.now();
  let supabaseSynced = false;

  if (supabaseAdmin) {
    // Check existing profile in Supabase (authoritative source of truth)
    const { data: existingProfile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .ilike('email', cleanEmail)
      .limit(1)
      .maybeSingle();

    if (existingProfile?.id) {
      return Response.json(
        { error: 'Conflict', message: 'Já existe uma conta cadastrada com este e-mail.' },
        { status: 409 }
      );
    }

    // Anti-abuse check in Supabase trial_eligibility (safe parameterized filters)
    const [{ data: existingEligKey }, { data: existingEligEmail }] = await Promise.all([
      supabaseAdmin
        .from('trial_eligibility')
        .select('identity_key')
        .eq('identity_key', cleanEmail)
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from('trial_eligibility')
        .select('identity_key')
        .ilike('email', cleanEmail)
        .limit(1)
        .maybeSingle(),
    ]);
    if (existingEligKey?.identity_key || existingEligEmail?.identity_key) {
      trialAlreadyUsed = true;
    }

    // Create authoritative Supabase Auth user (trigger handle_new_auth_user provisions tenant/profile/sub)
    const { data: createdAuth, error: authCreateErr } = await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: {
        name: cleanName,
        company_name: resolvedCompanyName,
        phone: phone ? String(phone).trim() : undefined,
        role: 'admin',
        role_label: 'Administrador',
        plan_id: resolvedPlanId,
        tenant_id: newTenantId,
        is_invited: false,
      },
    });

    if (authCreateErr || !createdAuth?.user?.id) {
      const msg = authCreateErr?.message || 'Não foi possível criar a conta no Supabase Auth.';
      if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('exists')) {
        return Response.json(
          { error: 'Conflict', message: 'Já existe uma conta cadastrada com este e-mail.' },
          { status: 409 }
        );
      }
      console.error('[api/auth/register] Erro Supabase Auth createUser:', msg);
      return Response.json({ error: 'AuthError', message: msg }, { status: 400 });
    }

    createdUserId = createdAuth.user.id;
  } else {
    // Offline/local-only mode check
    const existingLocal = db.users.find((u) => u.email && u.email.toLowerCase() === cleanEmail);
    if (existingLocal) {
      return Response.json(
        { error: 'Conflict', message: 'Já existe um usuário cadastrado com este e-mail.' },
        { status: 409 }
      );
    }
  }

  // Check if this e-mail already has an unclaimed active/trialing Stripe subscription
  const claimedSub = await findAndClaimStripeSubscriptionByEmail({
    tenantId: newTenantId,
    ownerUserId: createdUserId,
    email: cleanEmail,
  });

  const baseSub = BillingService.createTrialSubscription(newTenantId, createdUserId, now);
  const newSubscription = claimedSub.claimed
    ? {
        ...baseSub,
        billingCycle: claimedSub.billingCycle || resolvedCycle,
        status: claimedSub.status || ('active' as const),
        canonicalStatus: claimedSub.canonicalStatus || ('ACTIVE' as const),
        price: claimedSub.priceBrl || baseSub.price,
        currentPeriodStart: claimedSub.currentPeriodStart || now.toISOString(),
        currentPeriodEnd: claimedSub.currentPeriodEnd || baseSub.currentPeriodEnd,
        trialEndsAt: claimedSub.trialEndsAt || undefined,
        trialUsed: true,
        provider: 'stripe' as const,
        providerCustomerId: claimedSub.customerId,
        providerSubscriptionId: claimedSub.subscriptionId,
      }
    : trialAlreadyUsed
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

  const newTenant = {
    id: newTenantId,
    name: resolvedCompanyName,
    slug: tenantSlug,
    document: '',
    razaoSocial: resolvedCompanyName,
    nomeFantasia: resolvedCompanyName,
    email: cleanEmail,
    phone: phone ? String(phone).trim() : '',
    address: '',
    primaryColor: '#B88E4A',
    planId: resolvedPlanId,
    status: claimedSub.claimed ? 'active' : trialAlreadyUsed ? 'suspended' : 'trial',
    ownerId: createdUserId,
    createdAt: now.toISOString(),
  };

  const adminMatrix = buildRbacPresetMatrix('admin');
  const newUser = {
    id: createdUserId,
    username: cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9]/g, '_'),
    name: cleanName,
    email: cleanEmail,
    password: hashPassword(password),
    role: 'ADMIN',
    isAdmin: true,
    isOwner: true,
    isActive: true,
    rbacPreset: 'admin' as const,
    rbacMatrix: adminMatrix,
    tenantId: newTenantId,
    activeTenantId: newTenantId,
    photo: '',
    preferences: { theme: 'light', language: 'pt-BR' },
    createdAt: now.toISOString(),
  };

  // Guarantee authoritative correlation in Supabase (tenants + profiles + subscriptions + trial_eligibility)
  let stripeCustomerId: string | null = claimedSub.customerId || null;
  let stripeLinked = Boolean(claimedSub.claimed && claimedSub.customerId);
  if (supabaseAdmin) {
    const syncRes = await syncSubscriptionToSupabase({
      tenantId: newTenantId,
      tenantName: resolvedCompanyName,
      tenantEmail: cleanEmail,
      tenantSlug,
      tenantStatus: claimedSub.claimed ? 'active' : trialAlreadyUsed ? 'suspended' : 'trial',
      ownerUserId: createdUserId,
      planId: resolvedPlanId,
      status: newSubscription.status,
      canonicalStatus: newSubscription.canonicalStatus,
      billingCycle: newSubscription.billingCycle,
      priceBrl: claimedSub.claimed ? claimedSub.priceBrl || 0 : 0,
      stripeCustomerId: claimedSub.customerId || null,
      stripeSubscriptionId: claimedSub.subscriptionId || null,
      stripePriceId: claimedSub.priceId || null,
      currentPeriodStart: newSubscription.currentPeriodStart,
      currentPeriodEnd: newSubscription.currentPeriodEnd,
      trialStartedAt: claimedSub.claimed || trialAlreadyUsed ? null : newSubscription.trialStartedAt || null,
      trialEndsAt: claimedSub.claimed ? claimedSub.trialEndsAt || null : trialAlreadyUsed ? null : newSubscription.trialEndsAt || null,
      trialUsed: true,
    });
    supabaseSynced = syncRes.synced;
    if (syncRes.errors.length > 0) {
      console.error('[api/auth/register] Avisos ao sincronizar assinatura:', syncRes.errors);
    }

    const { error: profErr } = await supabaseAdmin.from('profiles').upsert(
      {
        id: createdUserId,
        tenant_id: newTenantId,
        email: cleanEmail,
        name: cleanName,
        phone: phone ? String(phone).trim() : null,
        role: 'admin',
        role_label: 'Administrador',
        is_owner: true,
        is_active: true,
        rbac_preset: 'admin',
        rbac_matrix: adminMatrix,
      },
      { onConflict: 'id' }
    );
    if (profErr) {
      console.error('[api/auth/register] Erro ao garantir profile owner:', profErr.message);
    }

    if (!trialAlreadyUsed && !claimedSub.claimed) {
      const { error: eligErr } = await supabaseAdmin.from('trial_eligibility').upsert(
        {
          identity_key: cleanEmail,
          email: cleanEmail,
          user_id: createdUserId,
          tenant_id: newTenantId,
          started_at: now.toISOString(),
        },
        { onConflict: 'identity_key' }
      );
      if (eligErr) {
        console.error('[api/auth/register] Erro ao gravar trial_eligibility:', eligErr.message);
      }
    }

    // Immediately correlate registered account with a Stripe Customer if not already claimed
    if (!stripeCustomerId) {
      const stripeLink = await ensureAndLinkStripeCustomerForAccount({
        tenantId: newTenantId,
        ownerUserId: createdUserId,
        email: cleanEmail,
        name: resolvedCompanyName,
      });
      stripeCustomerId = stripeLink.customerId;
      stripeLinked = stripeLink.linked;
      if (stripeCustomerId) {
        newSubscription.provider = 'stripe';
        newSubscription.providerCustomerId = stripeCustomerId;
      }
    }
  }

  // Optional direct Stripe Checkout immediately on signup (when no prior subscription was claimed)
  let checkoutUrl: string | null = null;
  let checkoutProvider: 'stripe' | 'sandbox' | undefined;
  if (Boolean(startCheckout) && !claimedSub.claimed) {
    try {
      const requestOrigin = new URL(request.url).origin;
      const origin = (
        request.headers.get('origin') ||
        process.env.NEXT_PUBLIC_APP_URL ||
        requestOrigin
      ).replace(/\/$/, '');
      const checkout = await createStripeCheckoutSession({
        mode: 'subscription',
        tenantId: newTenantId,
        ownerUserId: createdUserId,
        customerEmail: cleanEmail,
        customerName: resolvedCompanyName,
        billingCycle: resolvedCycle,
        successUrl: `${origin}/?checkout=success&cycle=${resolvedCycle}&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${origin}/?checkout=cancelled&cycle=${resolvedCycle}`,
      });
      checkoutUrl = checkout.url;
      checkoutProvider = checkout.provider;
    } catch (chkErr) {
      console.error('[api/auth/register] Erro ao abrir checkout Stripe no cadastro:', chkErr);
    }
  }

  // Mirror in local runtime DB using the REAL Supabase UUID
  const existingTenantIdx = db.tenants.findIndex((t) => t.id === newTenantId);
  if (existingTenantIdx === -1) db.tenants.push(newTenant);
  const existingUserIdx = db.users.findIndex(
    (u) => u.id === createdUserId || String(u.email || '').toLowerCase() === cleanEmail
  );
  if (existingUserIdx === -1) db.users.push(newUser);
  else db.users[existingUserIdx] = newUser;

  const existingSubIdx = db.subscriptions.findIndex((s) => s.organizationId === newTenantId);
  if (existingSubIdx === -1) db.subscriptions.push(newSubscription);
  else db.subscriptions[existingSubIdx] = newSubscription;

  if (!trialAlreadyUsed) {
    db.trialRegistry = [
      ...(db.trialRegistry || []).filter((e) => e.identityKey !== cleanEmail),
      {
        identityKey: cleanEmail,
        email: cleanEmail,
        userId: createdUserId,
        tenantId: newTenantId,
        startedAt: now.toISOString(),
      },
    ];
  }
  saveDb(db);

  // Send 20-day free trial welcome email via Resend
  if (!trialAlreadyUsed && newSubscription.trialEndsAt) {
    try {
      const appUrl = (
        request.headers.get('origin') ||
        process.env.NEXT_PUBLIC_APP_URL ||
        'http://localhost:3000'
      ).replace(/\/$/, '');
      const tpl = trialStartedEmailTemplate({
        name: cleanName,
        atelierName: resolvedCompanyName,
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

  writeAuditLog(
    db,
    cleanEmail,
    trialAlreadyUsed ? 'Conta Criada (Sem Novo Trial)' : 'Trial de 20 Dias Iniciado',
    trialAlreadyUsed
      ? `Novo ateliê registrado: ${resolvedCompanyName} (${newTenantId}). Elegibilidade de trial já utilizada.`
      : `Novo ateliê registrado: ${resolvedCompanyName} (${newTenantId}). Trial 20d até ${newSubscription.trialEndsAt}. Stripe: ${stripeLinked ? stripeCustomerId : 'pendente'}.`,
    newTenantId
  );

  const payload = {
    id: newUser.id,
    name: newUser.name,
    username: newUser.username,
    email: newUser.email,
    role: newUser.role,
    isAdmin: true,
    isOwner: true,
    tenantId: newTenantId,
    activeTenantId: newTenantId,
    rbacPreset: 'admin',
  };

  return Response.json(
    {
      user: {
        ...payload,
        photo: '',
        rbacMatrix: adminMatrix,
        preferences: newUser.preferences,
        createdAt: newUser.createdAt,
      },
      tenant: newTenant,
      subscription: newSubscription,
      stripeCustomerId,
      stripeLinked,
      stripeClaimed: claimedSub.claimed,
      checkoutUrl,
      checkoutProvider,
      trialStarted: !trialAlreadyUsed && !claimedSub.claimed,
      trialAlreadyUsed,
      supabaseSynced,
      accessToken: signJwt(payload, 3600),
      refreshToken: signJwt({ id: newUser.id, tokenVersion: 1 }, 86400 * 7),
    },
    { status: 201 }
  );
}
