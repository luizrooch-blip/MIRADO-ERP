import "server-only";
import Stripe from "stripe";
import { Aviso } from "@/lib/aviso";
import { reais } from "@/lib/formato";
import { pacotes, planos, type PlanoId } from "@/lib/planos";
import { amb } from "./ambiente";
import { admins, avisar } from "./avisos";
import { certo } from "./erros";
import { semRestricao } from "./supabase";

const cliente = () => { if (!amb.stripe) throw new Aviso("O pagamento ainda não foi ligado neste app."); return new Stripe(amb.stripe); };
const voltar = () => ({ success_url: `${amb.site}/cobranca?pago=1`, cancel_url: `${amb.site}/cobranca` });

async function clienteDoEspaco(s: Stripe, ws: string, nome: string, email: string) {
  const db = semRestricao();
  const { stripe_customer_id: id } = certo(await db.from("workspaces").select("stripe_customer_id").eq("id", ws).single()) as { stripe_customer_id: string | null };
  if (id) return id;
  const c = await s.customers.create({ name: nome, email, metadata: { workspace_id: ws } }, { idempotencyKey: `cliente:${ws}` });
  certo({ data: 1, error: (await db.from("workspaces").update({ stripe_customer_id: c.id }).eq("id", ws)).error });
  return c.id;
}

type Quem = { ws: string; email: string; espaco: { name: string; plan: PlanoId; stripe_subscription_id: string | null } };
export async function paginaDeAssinatura(q: Quem) {
  if (q.espaco.stripe_subscription_id) throw new Aviso("Este espaço já tem uma assinatura.");
  const s = cliente(), p = planos.estudio, customer = await clienteDoEspaco(s, q.ws, q.espaco.name, q.email), metadata = { workspace_id: q.ws, plano: "estudio" };
  const r = await s.checkout.sessions.create({ mode: "subscription", customer, locale: "pt-BR", metadata, subscription_data: { metadata }, line_items: [{ quantity: 1, price_data: { currency: "brl", unit_amount: p.centavos, recurring: { interval: "month" }, product_data: { name: `Plano ${p.nome}` } } }], ...voltar() });
  return r.url!;
}
export async function paginaDeCreditos(q: Quem, creditos: number) {
  const p = pacotes.find((x) => x.creditos === creditos);
  if (!p) throw new Aviso("Este pacote não existe mais. Atualize a página.");
  const s = cliente(), customer = await clienteDoEspaco(s, q.ws, q.espaco.name, q.email);
  const r = await s.checkout.sessions.create({ mode: "payment", customer, locale: "pt-BR", metadata: { workspace_id: q.ws, creditos: String(p.creditos) }, line_items: [{ quantity: 1, price_data: { currency: "brl", unit_amount: p.centavos, product_data: { name: `${p.creditos} créditos` } } }], ...voltar() });
  return r.url!;
}
export async function paginaDoCartao(customer: string | null) {
  if (!customer) throw new Aviso("Ainda não há pagamento neste espaço.");
  return (await cliente().billingPortal.sessions.create({ customer, return_url: `${amb.site}/cobranca` })).url;
}
/** Um clique: vale até o fim do período pago. */
export async function cancelarAssinatura(ws: string, id: string | null) {
  if (!id) throw new Aviso("Este espaço não tem assinatura.");
  await aplicarAssinatura(ws, await cliente().subscriptions.update(id, { cancel_at_period_end: true }), Math.floor(Date.now() / 1000));
}
/** Antes de apagar um espaço: se o cancelamento falhar, o espaço não é apagado. */
export async function cancelarNaHora(ws: string) {
  const { stripe_subscription_id: id } = certo(await semRestricao().from("workspaces").select("stripe_subscription_id").eq("id", ws).single()) as { stripe_subscription_id: string | null };
  if (id) await cliente().subscriptions.cancel(id);
}

/* ───── Avisos do Stripe ───── */

export function lerAvisoDoStripe(corpo: string, assinatura: string) {
  if (!amb.stripeAviso) throw new Error("Falta STRIPE_WEBHOOK_SECRET");
  return Stripe.webhooks.constructEvent(corpo, assinatura, amb.stripeAviso);
}
const idDe = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id);
async function espacoDoCliente(cliente: string | undefined, ws?: string | null) {
  if (!cliente && !ws) return null;
  const q = semRestricao().from("workspaces").select("id,plan,stripe_event_at,stripe_subscription_id");
  return certo(await (ws ? q.eq("id", ws) : q.eq("stripe_customer_id", cliente!)).maybeSingle()) as { id: string; plan: PlanoId; stripe_event_at: string | null; stripe_subscription_id: string | null } | null;
}
const limites = (p: PlanoId) => ({ plan: p, seat_limit: planos[p].lugares, storage_limit_bytes: planos[p].espaco });
const data = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

async function aplicarAssinatura(ws: string, a: Stripe.Subscription, criado: number) {
  const acabou = ["canceled", "unpaid", "incomplete_expired"].includes(a.status), vale = ["active", "trialing", "past_due"].includes(a.status);
  if (!acabou && !vale) return; // ainda incompleta: nada muda até o pagamento
  const fim = a.cancel_at ?? (a.cancel_at_period_end ? a.items.data[0]?.current_period_end : null);
  certo({ data: 1, error: (await semRestricao().from("workspaces").update({ ...limites(acabou ? "gratis" : "estudio"), plan_status: acabou ? "cancelled" : a.status === "past_due" ? "past_due" : "active", stripe_subscription_id: acabou ? null : a.id, plan_ends_at: acabou ? null : data(fim), stripe_event_at: data(criado) }).eq("id", ws)).error });
}
async function guardarFatura(ws: string, f: Stripe.Invoice) {
  if (!f.id || !f.status) return;
  certo({ data: 1, error: (await semRestricao().from("invoices").upsert({ workspace_id: ws, stripe_invoice_id: f.id, description: f.description ?? "", amount_cents: f.status === "paid" ? f.amount_paid : f.amount_due, currency: f.currency, status: f.status, issued_at: data(f.created)!, pdf_url: f.hosted_invoice_url ?? null }, { onConflict: "stripe_invoice_id" })).error });
}

/** Cada passo pode repetir sem efeito duplo: o Stripe manda o mesmo aviso mais de uma vez. */
export async function tratarAvisoDoStripe(ev: Stripe.Event) {
  const db = semRestricao();
  if ((certo(await db.from("webhook_events").select("id").eq("id", ev.id)) as unknown[]).length) return;
  switch (ev.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const c = ev.data.object, e = await espacoDoCliente(idDe(c.customer), c.metadata?.workspace_id);
      if (!e) break;
      const n = Number(c.metadata?.creditos);
      if (c.mode === "payment" && c.payment_status === "paid" && pacotes.some((p) => p.creditos === n)) certo({ data: 1, error: (await db.rpc("add_credits", { p_ws: e.id, p_amount: n, p_key: `compra:${c.id}` })).error });
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const a = ev.data.object, e = await espacoDoCliente(idDe(a.customer), a.metadata?.workspace_id);
      if (!e) break;
      // Aviso atrasado, ou de uma assinatura que já foi trocada, não desfaz o mais novo.
      if (e.stripe_event_at && Date.parse(e.stripe_event_at) > ev.created * 1000) break;
      if (e.stripe_subscription_id && e.stripe_subscription_id !== a.id && a.status !== "active") break;
      await aplicarAssinatura(e.id, a, ev.created);
      break;
    }
    case "invoice.paid": {
      const f = ev.data.object, e = await espacoDoCliente(idDe(f.customer));
      if (!e) break;
      await guardarFatura(e.id, f);
      if (f.billing_reason === "subscription_create" || f.billing_reason === "subscription_cycle") certo({ data: 1, error: (await db.rpc("reset_plan_credits", { p_ws: e.id, p_amount: planos.estudio.creditos, p_next: data(f.lines.data[0]?.period.end ?? f.created + 2_592_000) as string, p_key: `fatura:${f.id}` })).error });
      break;
    }
    case "invoice.payment_failed": {
      const f = ev.data.object, e = await espacoDoCliente(idDe(f.customer));
      if (!e) break;
      await guardarFatura(e.id, f);
      certo({ data: 1, error: (await db.from("workspaces").update({ plan_status: "past_due" }).eq("id", e.id).eq("plan", "estudio")).error });
      await avisar(e.id, await admins(e.id), { titulo: "O pagamento não passou", texto: `Atualize o cartão para pagar ${reais(f.amount_due)}.`, href: "/cobranca", chave: `fatura:${f.id}` });
      break;
    }
  }
  certo({ data: 1, error: (await db.from("webhook_events").upsert({ id: ev.id, provider: "stripe" }, { ignoreDuplicates: true })).error });
}
