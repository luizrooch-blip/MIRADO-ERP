import { createRequire } from "node:module";
const A = new URL("../", import.meta.url).pathname;
for (const l of (await import("node:fs")).readFileSync(A + ".env.local", "utf8").split("\n")) { const m = l.match(/^(\w+)=(.*)$/); if (m) process.env[m[1]] ??= m[2]; }
const S = await import(A + "scripts/semear.mjs");
export const { db, pessoa, espaco, encher } = S;
const { createServerClient } = createRequire(A + "x.js")("@supabase/ssr");
export const B = "http://localhost:3310", R = Date.now().toString(36) + process.pid.toString(36);
export async function cookiesDe(email, senha = process.env.SEMENTE_SENHA) {
  let jar = [];
  const c = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll: () => jar, setAll: (l) => { jar = l.map(({ name, value }) => ({ name, value })); } } });
  const { error } = await c.auth.signInWithPassword({ email, password: senha }); if (error) throw error;
  await new Promise((r) => setTimeout(r, 50));
  return jar.map((x) => ({ ...x, url: B, httpOnly: true, sameSite: "Lax" }));
}
const feitos = {};
const colegas = Promise.all([pessoa("Caio Prado", `caio-${R}@teste.example`), pessoa("Lia Torres", `lia-${R}@teste.example`)]);
export const CAIO = `caio-${R}@teste.example`;
export async function cena(chave, vazio) {
  return (feitos[chave] ??= (async () => {
    const email = `m-${chave.toLowerCase().slice(0, 30)}-${R}@teste.example`, eu = await pessoa("Marina Duarte", email), [c, l] = await colegas;
    const ws = await espaco("Estúdio Jabuti", vazio ? [[eu, "admin"]] : [[eu, "admin"], [c, "membro"], [l, "membro"]]);
    let ids = {};
    if (!vazio) { ids = await encher(ws, eu, [c, l]); await db.from("invitations").insert({ workspace_id: ws, email: "bento@teste.example", role: "leitor", token_hash: crypto.randomUUID(), invited_by: eu }); }
    return { email, eu, ws, ids, cookies: await cookiesDe(email) };
  })());
}
export async function faxina() {
  for (let pg = 1; ; pg++) { const { data } = await db.auth.admin.listUsers({ perPage: 200 }); const l = data.users.filter((u) => u.email.endsWith("@teste.example")); if (!l.length || pg > 10) break; const { data: m } = await db.from("memberships").select("workspace_id").in("user_id", l.map((u) => u.id)); for (const w of new Set((m ?? []).map((x) => x.workspace_id))) await db.from("workspaces").delete().eq("id", w); for (const u of l) await db.auth.admin.deleteUser(u.id); }
}
