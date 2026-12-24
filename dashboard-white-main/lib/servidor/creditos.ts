import "server-only";
import { planos, type PlanoId } from "@/lib/planos";
import { admins, avisar } from "./avisos";
import { certo } from "./erros";
import type { Espaco } from "./sessao";
import { semRestricao } from "./supabase";

/** Cobra antes de usar a IA. Devolve a função que desfaz a cobrança, se a IA falhar. */
export async function cobrar(s: { espaco: Espaco; ws: string; eu: string }, e: { tipo: "chat" | "image" | "document"; valor: number; modelo?: string; projetoId?: string | null }) {
  const db = semRestricao(), chave = crypto.randomUUID();
  const saldo = certo(await db.rpc("spend_credits", { p_ws: s.ws, p_user: s.eu, p_amount: e.valor, p_kind: e.tipo, p_key: chave, p_model: e.modelo, p_project: e.projetoId ?? undefined })) as number;
  const limite = planos[s.espaco.plan as PlanoId].creditos * 0.1;
  if (saldo < limite) await avisar(s.ws, await admins(s.ws, "creditos"), { titulo: "Créditos acabando", texto: `Restam ${saldo} créditos neste espaço.`, href: "/cobranca", chave: `creditos:${s.ws}:${s.espaco.credits_reset_at}` });
  return { chave, devolver: async () => { const { error } = await db.rpc("refund_credits", { p_ws: s.ws, p_key: chave }); if (error) console.error("Crédito não devolvido:", error.message); } };
}
