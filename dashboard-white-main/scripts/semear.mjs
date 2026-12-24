// Enche o banco LOCAL com dados inventados. Nunca roda fora deste computador.
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { exemplos } from "./exemplos.mjs";

const url = process.env.SUPABASE_URL ?? "";
if (!["127.0.0.1", "localhost"].includes(new URL(url || "http://x").hostname)) throw new Error("A semente só roda no banco local.");
export const db = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const iso = (em) => new Date(em).toISOString();

/** Cria uma pessoa com e-mail confirmado. */
export async function pessoa(nome, email, senha = process.env.SEMENTE_SENHA) {
  return ok(await db.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { full_name: nome } })).user.id;
}
/** Cria um espaço no plano Estúdio. pessoas: [[id, papel]]. */
export async function espaco(nome, pessoas) {
  const [{ id }] = ok(await db.from("workspaces").insert({ name: nome, plan: "estudio", seat_limit: 5, storage_limit_bytes: 5 * 1024 ** 3, plan_credits: 12000, credits_reset_at: iso(Date.now() + 9 * 86_400_000) }).select("id"));
  ok(await db.from("memberships").insert(pessoas.map(([user_id, role], i) => ({ workspace_id: id, user_id, role, created_at: iso(Date.now() + i) }))));
  return id;
}
/** Enche um espaço com os exemplos. */
export async function encher(ws, eu, colegas = []) {
  const x = exemplos(), ids = {}, n = (k) => (k ? (ids[k] ??= randomUUID()) : null), base = { workspace_id: ws, created_by: eu };
  ok(await db.from("projects").insert(x.projetos.map((p) => ({ ...base, id: n(p.id), name: p.nome, description: p.sobre, status: p.status, progress: p.progresso, created_at: iso(p.em), updated_at: iso(p.em) }))));
  ok(await db.from("conversations").insert(x.conversas.map((c) => ({ ...base, id: n(c.id), title: c.titulo, project_id: n(c.projetoId), model: c.modelo, pinned: c.fixada, last_message_at: iso(c.em), created_at: iso(c.em - 60_000) }))));
  ok(await db.from("messages").insert(x.conversas.flatMap((c) => c.mensagens.map((m) => ({ workspace_id: ws, conversation_id: n(c.id), created_by: m.autor === "pessoa" ? eu : null, author: m.autor, body: m.texto, created_at: iso(m.em) })))));
  ok(await db.from("images").insert(x.imagens.map((i) => ({ ...base, id: n(i.id), prompt: i.descricao, aspect: i.proporcao, project_id: n(i.projetoId), seed: i.semente, created_at: iso(i.em) }))));
  ok(await db.from("files").insert(x.arquivos.map((a) => ({ ...base, id: n(a.id), name: a.nome, kind: a.tipo, size_bytes: Math.round(a.tamanho), project_id: n(a.projetoId), created_at: iso(a.em), updated_at: iso(a.em) }))));
  ok(await db.from("documents").insert(x.documentos.map((d) => ({ ...base, id: n(d.id), body: d.texto, revision: d.revisao, updated_at: iso(d.em) }))));
  ok(await db.from("document_versions").insert(x.documentos.flatMap((d) => d.versoes.map((v) => ({ workspace_id: ws, created_by: colegas[0] && v.numero === 1 ? colegas[0] : eu, document_id: n(d.id), number: v.numero, title: v.titulo, body: v.texto, created_at: iso(v.em) })))));
  ok(await db.from("sources").insert(x.fontes.map((f) => ({ ...base, id: n(f.id), name: f.nome, kind: f.tipo, location: f.local, content: f.tipo === "texto" ? f.local : "", project_id: n(f.projetoId), status: f.status, synced_at: iso(f.em) }))));
  ok(await db.from("document_sources").insert({ ...base, document_id: n(x.documentos[0].id), source_id: n(x.fontes[0].id) }));
  ok(await db.from("prompts").insert(x.prompts.map((p) => ({ ...base, id: n(p.id), title: p.titulo, category: p.categoria, body: p.texto, use_count: p.usos }))));
  ok(await db.from("notifications").insert(x.avisos.map((a) => ({ workspace_id: ws, user_id: eu, title: a.titulo, body: a.texto, href: a.href.replace(/d1$/, n("d1")), read_at: a.lido ? iso(a.em) : null, created_at: iso(a.em) }))));
  const fav = [...x.projetos.filter((p) => p.favorito).map((p) => ["project", p.id]), ...x.imagens.filter((i) => i.favorita).map((i) => ["image", i.id]), ...x.prompts.filter((p) => p.favorito).map((p) => ["prompt", p.id])];
  ok(await db.from("favorites").insert(fav.map(([item_type, id]) => ({ workspace_id: ws, user_id: eu, item_type, item_id: n(id) }))));
  // Quatro semanas de uso, mais forte nas tardes de dia útil.
  const gente = [eu, eu, ...colegas], custos = { rapido: 5, equilibrado: 10, detalhado: 25 }, uso = [];
  let r = 7; const sorte = (m) => (r = (r * 16807) % 2147483647) % m;
  for (let d = 0; d < 28; d++) for (let i = 0; i < 4 + sorte(9); i++) {
    const quando = new Date(); quando.setDate(quando.getDate() - d); quando.setHours([9, 10, 11, 14, 14, 15, 15, 16, 19][sorte(9)], sorte(60));
    if (quando > new Date() || ([0, 6].includes(quando.getDay()) && sorte(3))) continue;
    const tipo = ["chat", "chat", "chat", "document"][sorte(4)], model = tipo === "chat" ? Object.keys(custos)[sorte(3)] : null, valor = model ? custos[model] : 10;
    uso.push({ workspace_id: ws, project_id: n([null, ...x.projetos.map((p) => p.id)][sorte(x.projetos.length + 1)]), user_id: gente[sorte(gente.length)], kind: tipo, model, plan_delta: -valor, idempotency_key: randomUUID(), created_at: quando.toISOString() });
  }
  ok(await db.from("credit_entries").insert(uso));
  ok(await db.from("workspaces").update({ plan_credits: 12000 + uso.reduce((s, u) => s + u.plan_delta, 0) }).eq("id", ws));
  return Object.fromEntries(Object.entries(ids));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const antigas = ok(await db.auth.admin.listUsers({ perPage: 1000 })).users.filter((u) => /@exemplo\.com$/.test(u.email));
  if (antigas.length) { ok(await db.from("workspaces").delete().eq("name", "Estúdio Jabuti")); for (const u of antigas) ok(await db.auth.admin.deleteUser(u.id)); }
  const marina = await pessoa("Marina Duarte", "marina@exemplo.com"), caio = await pessoa("Caio Prado", "caio@exemplo.com"), lia = await pessoa("Lia Torres", "lia@exemplo.com");
  const ws = await espaco("Estúdio Jabuti", [[marina, "admin"], [caio, "membro"], [lia, "leitor"]]);
  await encher(ws, marina, [caio, lia]);
  console.log("Pronto. Entre com marina@exemplo.com e a senha SEMENTE_SENHA do .env.local.");
}
