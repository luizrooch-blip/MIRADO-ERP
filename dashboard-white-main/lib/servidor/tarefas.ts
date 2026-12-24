import "server-only";
import { planos } from "@/lib/planos";
import { amb } from "./ambiente";
import { apagarArquivos } from "./arquivos";
import { enviarEmail, reenviarEmails } from "./email";
import { certo } from "./erros";
import { semRestricao } from "./supabase";

const atras = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

/** Plano grátis renova aqui. O pago renova quando o Stripe confirma a fatura. */
async function creditos() {
  const db = semRestricao();
  const l = certo(await db.from("workspaces").select("id,credits_reset_at").eq("plan", "gratis").lte("credits_reset_at", new Date().toISOString()).limit(500)) as { id: string; credits_reset_at: string }[];
  for (const w of l) {
    const proxima = new Date(w.credits_reset_at);
    while (proxima <= new Date()) proxima.setUTCMonth(proxima.getUTCMonth() + 1);
    certo({ data: 1, error: (await db.rpc("reset_plan_credits", { p_ws: w.id, p_amount: planos.gratis.creditos, p_next: proxima.toISOString(), p_key: `renova:${w.credits_reset_at}` })).error });
  }
  return `${l.length} espaços renovados`;
}

async function limpeza() {
  const db = semRestricao(), feito: string[] = [];
  // Respostas que o servidor começou e não terminou: devolve os créditos.
  const m = certo(await db.from("messages").select("id,workspace_id,charge_key").eq("status", "streaming").lt("created_at", atras(1)).limit(500)) as { id: string; workspace_id: string; charge_key: string | null }[];
  for (const x of m) { if (x.charge_key) await db.rpc("refund_credits", { p_ws: x.workspace_id, p_key: x.charge_key }); await db.from("messages").delete().eq("id", x.id); }
  feito.push(`${m.length} respostas`);
  const f = certo(await db.from("files").select("id,workspace_id").eq("status", "enviando").lt("created_at", atras(24)).limit(500)) as { id: string; workspace_id: string }[];
  for (const x of f) await apagarArquivos(x.workspace_id, [x.id]);
  feito.push(`${f.length} envios`);
  await db.from("invitations").delete().is("accepted_at", null).lt("expires_at", atras(24 * 7));
  await db.from("rate_hits").delete().lt("started_at", atras(24));
  await db.from("email_outbox").delete().eq("status", "enviado").lt("created_at", atras(24 * 30));
  await db.from("job_runs").delete().eq("ok", true).lt("created_at", atras(24 * 30));
  certo({ data: 1, error: (await db.rpc("clean_favorites")).error });
  feito.push(await reenviarEmails());
  return feito.join(", ");
}

async function resumo() {
  const l = certo(await semRestricao().rpc("weekly_digest")) as { user_id: string; email: string; name: string; workspace: string; total: number }[];
  const semana = new Date().toISOString().slice(0, 10);
  for (const x of l) await enviarEmail({ para: x.email, assunto: "Sua semana no Dashboard White", titulo: `Olá, ${x.name.split(" ")[0] || "tudo bem"}`, texto: `Nos últimos 7 dias, você usou a IA ${x.total} ${x.total === 1 ? "vez" : "vezes"} em ${x.workspace}.\n\nPara parar de receber, desligue o resumo em Configurações.`, botao: { texto: "Abrir o painel", href: amb.site }, chave: `resumo:${x.user_id}:${x.workspace}:${semana}` });
  return `${l.length} resumos`;
}

export const tarefas: Record<string, () => Promise<string>> = { creditos, limpeza, resumo };
