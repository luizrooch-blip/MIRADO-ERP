const ler = (n: string) => process.env[n]?.trim() || undefined;
const exigir = (n: string) => { const v = ler(n); if (!v) throw new Error(`Falta ${n} no .env.local`); return v; };

export const producao = process.env.NODE_ENV === "production";
export const amb = {
  get site() { return (ler("SITE_URL") ?? "http://localhost:3310").replace(/\/$/, ""); },
  get supabaseUrl() { return exigir("SUPABASE_URL"); },
  get supabaseChave() { return exigir("SUPABASE_PUBLISHABLE_KEY"); },
  get supabaseSecreta() { return exigir("SUPABASE_SECRET_KEY"); },
  get ia() { return ler("ANTHROPIC_API_KEY"); },
  get iaModelo() { return ler("ANTHROPIC_MODEL") ?? "claude-opus-5-5"; },
  get stripe() {
    const v = ler("STRIPE_SECRET_KEY");
    // Trava: chave real só depois que a Etapa 11 liberar.
    if (v && !/^(sk|rk)_test_/.test(v) && ler("PAGAMENTO_REAL") !== "sim") throw new Error("A chave do Stripe não é de teste. Use uma que comece com sk_test_.");
    return v;
  },
  get stripeAviso() { return ler("STRIPE_WEBHOOK_SECRET"); },
  get resend() { return ler("RESEND_API_KEY"); },
  get remetente() { return ler("EMAIL_REMETENTE") ?? "Dashboard White <oi@dashboard-white.test>"; },
  get suporte() { return ler("EMAIL_SUPORTE"); },
  get mailpit() { return producao ? undefined : ler("MAILPIT_URL"); },
  get cron() { return ler("CRON_SECRET"); },
};
