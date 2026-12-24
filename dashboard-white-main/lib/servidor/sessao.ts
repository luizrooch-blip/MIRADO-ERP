import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { Aviso } from "@/lib/aviso";
import type { Papel } from "@/lib/data/tipos";
import type { PlanoId } from "@/lib/planos";
import { producao } from "./ambiente";
import { certo } from "./erros";
import { comoPessoa } from "./supabase";

export type Espaco = { id: string; name: string; plan: PlanoId; plan_status: string; plan_ends_at: string | null; seat_limit: number; storage_limit_bytes: number; plan_credits: number; extra_credits: number; credits_reset_at: string | null; stripe_customer_id: string | null; stripe_subscription_id: string | null };

const nivel = (token = "") => { try { return (JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()) as { aal?: string }).aal; } catch { return undefined; } };
/** Quem está logado, mesmo que ainda falte a segunda etapa. Só para as telas e ações dela. */
export const quem = cache(async () => {
  await connection();
  const sb = await comoPessoa();
  // Pergunta ao servidor de login, e não só ao cookie: "sair de tudo" vale na hora.
  const { data: { user }, error } = await sb.auth.getUser();
  if (user) {
    const duas = !!user.factors?.some((f) => f.status === "verified");
    // O getUser acabou de conferir este mesmo token, então dá para confiar no que ele diz.
    return { sb, eu: user.id, email: user.email ?? "", duas, falta: duas && nivel((await sb.auth.getSession()).data.session?.access_token) !== "aal2" };
  }
  if (error && (!error.status || error.status >= 500)) throw new Error("O login não respondeu");
  return null;
});

/** Quem está logado, sem exigir espaço. Se ligou a segunda etapa, já passou por ela. */
export const pessoa = cache(async () => {
  const p = await quem();
  if (p?.falta) { const volta = (await headers()).get("x-caminho"); redirect(volta && volta !== "/" ? `/verificar?voltar=${encodeURIComponent(volta)}` : "/verificar"); }
  return p;
});

/** Quem está logado e em qual espaço. Sem login, vai para Entrar; sem espaço, para Começar. */
export const sessao = cache(async () => {
  if (!producao) {
    // Só para testes: cookie "cenario" = erro ou lento.
    const cenario = (await cookies()).get("cenario")?.value;
    if (cenario === "erro") throw new Error("Falha de teste nos dados");
    if (cenario === "lento") await new Promise((r) => setTimeout(r, 3000));
  }
  const p = await pessoa();
  if (!p) { const volta = (await headers()).get("x-caminho"); redirect(volta && volta !== "/" ? `/entrar?voltar=${encodeURIComponent(volta)}` : "/entrar"); }
  const lista = certo(await p.sb.from("memberships").select("role, created_at, w:workspaces(id,name,plan,plan_status,plan_ends_at,seat_limit,storage_limit_bytes,plan_credits,extra_credits,credits_reset_at,stripe_customer_id,stripe_subscription_id)").eq("user_id", p.eu).order("created_at")) as unknown as { role: Papel; w: Espaco }[];
  if (!lista.length) redirect("/comecar");
  const escolhido = (await cookies()).get("espaco")?.value;
  const atual = lista.find((m) => m.w.id === escolhido) ?? lista[0];
  return { ...p, papel: atual.role, espaco: atual.w, ws: atual.w.id, espacos: lista.map((m) => ({ id: m.w.id, nome: m.w.name })) };
});

/** Quem pode criar e mudar coisas. */
export async function quemEscreve() {
  const s = await sessao();
  if (s.papel === "leitor") throw new Aviso("Seu papel neste espaço é só de leitura.");
  return s;
}
export async function quemAdministra() {
  const s = await sessao();
  if (s.papel !== "admin") throw new Aviso("Só quem administra o espaço pode fazer isso.");
  return s;
}
