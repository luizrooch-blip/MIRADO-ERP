// Tenta quebrar as regras de acesso, os créditos, o pagamento e as tarefas. Só no banco local.
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { B, R, cena, db, espaco, faxina, pessoa } from "./gente.mjs";
const A = new URL("../", import.meta.url).pathname, req = createRequire(A + "x.js");
const { createClient } = req("@supabase/supabase-js"), Stripe = req("stripe");
let ok = 0, ruim = 0;
const codigos = {};
const v = (nome, certo, extra = "") => { if (certo?.code ?? certo?.message) (codigos[certo.code ?? certo.message] ??= []).push(nome); if (certo) ok++; else { ruim++; console.log("FALHA", nome, typeof extra === "string" ? extra : JSON.stringify(extra)); } };
const cli = (t) => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, ...(t ? { global: { headers: { Authorization: `Bearer ${t}` } } } : {}) });
const como = async (email) => { const { data, error } = await cli().auth.signInWithPassword({ email, password: process.env.SEMENTE_SENHA }); if (error) throw error; return cli(data.session.access_token); };

const a = await cena("segA"), x = await cena("segX");
const mail = (n) => `${n}-seg-${R}@teste.example`;
const mId = await pessoa("Membro", mail("membro")), lId = await pessoa("Leitor", mail("leitor"));
await db.from("workspaces").update({ seat_limit: 9 }).eq("id", a.ws);
await db.from("memberships").insert([{ workspace_id: a.ws, user_id: mId, role: "membro" }, { workspace_id: a.ws, user_id: lId, role: "leitor" }]);
const [A_, X, M, L, N] = [await como(a.email), await como(x.email), await como(mail("membro")), await como(mail("leitor")), cli()];
await db.from("invoices").insert({ workspace_id: a.ws, stripe_invoice_id: `in_${R}`, description: "x", amount_cents: 1, currency: "brl", status: "paid", issued_at: new Date().toISOString() });

/* 1. Quem é de fora não vê nem muda nada */
const deEspaco = ["memberships", "invitations", "projects", "conversations", "messages", "files", "documents", "document_versions", "document_sources", "images", "sources", "prompts", "favorites", "notifications", "credit_entries", "invoices", "support_requests"];
const servidor = ["webhook_events", "email_outbox", "job_runs", "rate_hits"];
for (const t of deEspaco) {
  const { count } = await db.from(t).select("id", { count: "exact", head: true }).eq("workspace_id", a.ws);
  if (!["support_requests"].includes(t)) v(`${t}: há dados para testar`, count > 0, String(count));
  for (const [q, c] of [["outro espaço", X], ["sem login", N]]) {
    const r = await c.from(t).select("id").eq("workspace_id", a.ws);
    v(`${t}: ${q} não lê`, !r.data?.length, r);
    const d = await c.from(t).delete().eq("workspace_id", a.ws).select("id"); v(`${t}: ${q} não apaga`, !d.data?.length, d);
  }
  const u = await X.from(t).update({ workspace_id: x.ws }).eq("workspace_id", a.ws).select("id"); v(`${t}: de fora não puxa para si`, !u.data?.length, u);
  const i = await X.from(t).insert({ workspace_id: a.ws }).select("id"); v(`${t}: de fora não cria`, i.error, i);
  const depois = await db.from(t).select("id", { count: "exact", head: true }).eq("workspace_id", a.ws); v(`${t}: nada sumiu`, depois.count === count);
}
for (const t of servidor) for (const c of [A_, X, N]) { const r = await c.from(t).select("*").limit(1); v(`${t}: fechada`, r.error || !r.data.length, r); }
v("espaço: de fora não lê", !(await X.from("workspaces").select("id").eq("id", a.ws)).data.length);
v("perfil: de fora não lê", !(await X.from("profiles").select("id").eq("id", a.eu)).data.length);
v("perfil: colega lê", (await M.from("profiles").select("id").eq("id", a.eu)).data.length === 1);
v("convite: código nunca sai", (await A_.from("invitations").select("token_hash").eq("workspace_id", a.ws)).error);

/* 2. Funções do banco */
for (const [f, p] of [["add_credits", { p_ws: a.ws, p_amount: 9999, p_key: "x" }], ["spend_credits", { p_ws: a.ws, p_user: a.eu, p_amount: 1, p_kind: "chat", p_key: "x" }], ["refund_credits", { p_ws: a.ws, p_key: "x" }], ["reset_plan_credits", { p_ws: a.ws, p_amount: 9999, p_next: new Date().toISOString(), p_key: "x" }], ["reserve_file", { p_ws: a.ws, p_user: a.eu, p_project: null, p_name: "a", p_kind: "pdf", p_mime: "a", p_size: 1 }], ["check_rate", { p_key: "x", p_max: 1, p_seconds: 1 }], ["weekly_digest", {}], ["clean_favorites", {}]]) for (const c of [A_, N]) { const r = await c.rpc(f, p); v(`função ${f} é só do servidor`, r.error, r); }
v("team de outro espaço vem vazia", !(await X.rpc("team", { p_ws: a.ws })).data?.length);
v("uso de outro espaço vem zerado", !/[1-9]/.test(JSON.stringify((await X.rpc("usage_stats", { p_ws: a.ws })).data ?? 0).replace(/"[^"]*"/g, "")), JSON.stringify((await X.rpc("usage_stats", { p_ws: a.ws })).data).slice(0, 300));
v("documento de outro espaço não salva", (await X.rpc("save_document", { p_id: a.ids.d1, p_title: "x", p_body: "x", p_revision: 1 })).error);
v("documento não nasce em outro espaço", (await X.rpc("create_document", { p_ws: a.ws, p_title: "x", p_body: "" })).error);
v("documento não nasce pelo leitor", (await L.rpc("create_document", { p_ws: a.ws, p_title: "x", p_body: "" })).error);
v("documento não é salvo pelo leitor", (await L.rpc("save_document", { p_id: a.ids.d1, p_title: "x", p_body: "x", p_revision: 1 })).error);
v("segundo espaço grátis é recusado", (await A_.rpc("create_workspace", { p_name: "outro" })).error || (await A_.rpc("create_workspace", { p_name: "mais um" })).error);
v("nome gigante é recusado", (await X.rpc("create_workspace", { p_name: "x".repeat(5000) })).error);

/* 3. Papéis */
for (const t of ["projects", "prompts", "conversations"]) {
  const i = await L.from(t).insert(t === "projects" ? { workspace_id: a.ws, name: "x" } : t === "prompts" ? { workspace_id: a.ws, title: "x", body: "x", category: "Texto" } : { workspace_id: a.ws, title: "x" }); v(`leitor não cria ${t}`, i.error, i);
  v(`leitor lê ${t}`, !(await L.from(t).select("id").eq("workspace_id", a.ws)).error);
}
for (const t of ["projects", "prompts", "sources"]) { v(`leitor não apaga ${t}`, !(await L.from(t).delete().eq("workspace_id", a.ws).select("id")).data?.length); }
v("leitor não edita projeto", !(await L.from("projects").update({ name: "x" }).eq("workspace_id", a.ws).select("id")).data?.length);
v("leitor não vira admin", !(await L.from("memberships").update({ role: "admin" }).eq("user_id", lId).select("id")).data?.length);
v("membro não vira admin", !(await M.from("memberships").update({ role: "admin" }).eq("user_id", mId).select("id")).data?.length);
v("membro não remove colega", !(await M.from("memberships").delete().eq("user_id", lId).select("id")).data?.length);
v("membro não lê convites", !(await M.from("invitations").select("id").eq("workspace_id", a.ws)).data?.length);
v("membro não lê faturas", !(await M.from("invoices").select("id").eq("workspace_id", a.ws)).data?.length);
v("membro não renomeia espaço", !(await M.from("workspaces").update({ name: "x" }).eq("id", a.ws).select("id")).data?.length);
for (const campos of [{ plan: "estudio" }, { plan_credits: 99999 }, { extra_credits: 99999 }, { seat_limit: 99 }, { storage_limit_bytes: 1e12 }, { stripe_customer_id: "x" }]) v(`nem admin muda ${Object.keys(campos)}`, (await A_.from("workspaces").update(campos).eq("id", a.ws)).error);
v("último admin não se rebaixa", (await A_.from("memberships").update({ role: "leitor" }).eq("user_id", a.eu).eq("workspace_id", a.ws)).error);
v("último admin não sai", (await A_.from("memberships").delete().eq("user_id", a.eu).eq("workspace_id", a.ws)).error);
v("ninguém entra sozinho", (await X.from("memberships").insert({ workspace_id: a.ws, user_id: x.eu, role: "admin" })).error);
v("ninguém escreve mensagem direto", (await A_.from("messages").insert({ workspace_id: a.ws, conversation_id: a.ids.c1, author: "ia", body: "x" })).error);
const part = (await db.from("conversations").insert({ workspace_id: a.ws, created_by: a.eu, title: "Particular" }).select("id").single()).data.id;
v("conversa particular: colega não vê", !(await M.from("conversations").select("id").eq("id", part)).data.length);
v("conversa particular: dono vê", (await A_.from("conversations").select("id").eq("id", part)).data.length === 1);
v("conversa não aponta para projeto de fora", (await X.from("conversations").insert({ workspace_id: x.ws, title: "x", project_id: a.ids.aurora })).error);
v("arquivo não aponta para projeto de fora", (await X.from("files").update({ project_id: a.ids.aurora }).eq("workspace_id", x.ws).select("id")).error);

v("perfil: ninguém aponta a foto para outro arquivo", (await A_.from("profiles").update({ avatar_path: `${x.eu}/x` }).eq("id", a.eu)).error);
v("documento: ninguém cria o link direto no banco", (await A_.from("documents").update({ share_token: "x".repeat(32) }).eq("id", a.ids.d1).select("id")).error);
v("documento: ninguém de fora lê o código do link", !(await X.from("documents").select("share_token").eq("id", a.ids.d1)).data?.length);
v("fonte de fora não entra no documento", (await X.from("document_sources").insert({ workspace_id: x.ws, document_id: x.ids.d1, source_id: a.ids.f2 })).error);
v("documento de fora não recebe fonte", (await X.from("document_sources").insert({ workspace_id: a.ws, document_id: a.ids.d1, source_id: a.ids.f2 })).error);
v("leitor não liga fonte", (await L.from("document_sources").insert({ workspace_id: a.ws, document_id: a.ids.d1, source_id: a.ids.f2 })).error);
v("leitor não arquiva projeto", !(await L.from("projects").update({ archived_at: new Date().toISOString() }).eq("workspace_id", a.ws).select("id")).data?.length);
for (const c of [A_, X, N]) { const f = `${a.eu}/x`; v("fotos: ninguém envia direto", (await c.storage.from("fotos").upload(f, new Blob(["x"], { type: "image/png" }), { contentType: "image/png" })).error); v("fotos: ninguém lista direto", !(await c.storage.from("fotos").list(a.eu)).data?.length); }
{ // Duas etapas valem no banco: com só a senha, nada aparece.
  const mail2 = mail("duas"), id = await pessoa("Duas", mail2), ws = await espaco("Cofre", [[id, "admin"]]); await db.from("projects").insert({ workspace_id: ws, created_by: id, name: "Segredo" });
  await db.from("notifications").insert({ workspace_id: ws, user_id: id, title: "x" });
  const C = cli(); const { data: e } = await C.auth.signInWithPassword({ email: mail2, password: process.env.SEMENTE_SENHA });
  const antes = cli(e.session.access_token); v("duas etapas: antes de ligar, lê", (await antes.from("projects").select("id").eq("workspace_id", ws)).data.length === 1);
  const { data: f } = await C.auth.mfa.enroll({ factorType: "totp", friendlyName: "t" }); v("duas etapas: cadastro sem código ainda não tranca", (await antes.from("projects").select("id").eq("workspace_id", ws)).data.length === 1);
  const { createHmac } = await import("node:crypto"); const bits = [...f.totp.secret].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join(""), m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = createHmac("sha1", Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))).update(m).digest(), o = h[19] & 15, cod = String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
  const r = await C.auth.mfa.challengeAndVerify({ factorId: f.id, code: cod }); v("duas etapas: liga com o código", !r.error, r);
  const forte = cli(r.data?.access_token), fraco = await como(mail2);
  v("duas etapas: com o código, lê", (await forte.from("projects").select("id").eq("workspace_id", ws)).data.length === 1);
  for (const t of ["projects", "memberships", "notifications", "workspaces", "credit_entries"]) v(`duas etapas: só com a senha, ${t} vem vazia`, !(await fraco.from(t).select("*")).data?.length);
  v("duas etapas: só com a senha, perfil vem vazio", !(await fraco.from("profiles").select("id")).data?.length);
  v("duas etapas: só com a senha, equipe vem vazia", !(await fraco.rpc("team", { p_ws: ws })).data?.length);
  v("duas etapas: só com a senha, não cria projeto", (await fraco.from("projects").insert({ workspace_id: ws, name: "x" })).error);
  v("duas etapas: só com a senha, não sai do espaço", !(await fraco.from("memberships").delete().eq("user_id", id).select("id")).data?.length);
  const { createHash } = await import("node:crypto"), conv = crypto.randomUUID(); await db.from("invitations").insert({ workspace_id: a.ws, email: mail2, role: "leitor", invited_by: a.eu, token_hash: createHash("sha256").update(conv).digest("hex") });
  v("duas etapas: só com a senha, não aceita convite", (await fraco.rpc("accept_invitation", { p_token: conv })).error); v("duas etapas: só com a senha, não cria espaço", (await fraco.rpc("create_workspace", { p_name: "x" })).error); await db.from("invitations").delete().eq("email", mail2);
  const D = cli(); await D.auth.signInWithPassword({ email: mail2, password: process.env.SEMENTE_SENHA }); v("duas etapas: só com a senha, não desliga", (await D.auth.mfa.unenroll({ factorId: f.id })).error); v("duas etapas: só com a senha, não troca a senha", (await D.auth.updateUser({ password: "outra-senha-123" })).error); }

/* 4. Arquivos */
const caminho = `${a.ws}/${crypto.randomUUID()}`;
v("balde: servidor envia", !(await db.storage.from("arquivos").upload(caminho, new Blob(["segredo"], { type: "text/plain" }), { contentType: "text/plain" })).error);
for (const c of [A_, X, N]) {
  v("balde: ninguém baixa direto", (await c.storage.from("arquivos").download(caminho)).error);
  v("balde: ninguém lista direto", !(await c.storage.from("arquivos").list(a.ws)).data?.length);
  v("balde: ninguém envia direto", (await c.storage.from("arquivos").upload(`${a.ws}/x`, new Blob(["x"], { type: "text/plain" }), { contentType: "text/plain" })).error);
  v("balde: ninguém cria link direto", (await c.storage.from("arquivos").createSignedUrl(caminho, 60)).error);
}
v("balde: endereço público não funciona", !(await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/arquivos/${caminho}`)).ok);
v("balde: tipo proibido é recusado", (await db.storage.from("arquivos").upload(`${a.ws}/h`, new Blob(["<script>"], { type: "text/html" }), { contentType: "text/html" })).error);
await db.storage.from("arquivos").remove([caminho]);

/* 5. Pelo site */
const biscoito = (s) => s.cookies.map((c) => `${c.name}=${c.value}`).join("; ");
const pegar = (u, s, o = {}) => fetch(B + u, { redirect: "manual", ...o, headers: { ...(s ? { cookie: biscoito(s) } : {}), ...o.headers } });
for (const u of ["/", "/conversas", "/projetos", "/arquivos", "/equipe", "/cobranca", "/uso", "/configuracoes", "/comecar", "/nova-senha"]) { const r = await pegar(u); v(`sem login, ${u} vai para Entrar`, r.status === 307 && new URL(r.headers.get("location"), B).href.startsWith(`${B}/entrar`), `${r.status} ${r.headers.get("location")}`); }
for (const u of ["/compartilhado/nada", "/compartilhado/" + "a".repeat(32), "/compartilhado/%00"]) { const r = await pegar(u); v(`${u}: link que não existe não mostra nada`, r.status < 500 && /não vale mais/.test(await r.text()), `${r.status}`); }
for (const u of ["/entrar", "/criar-conta", "/esqueci", "/privacidade"]) v(`${u} abre sem login`, (await pegar(u)).status === 200);
const conversar = (s, corpo) => pegar("/api/chat", s, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
const novaId = () => crypto.randomUUID();
v("chat sem login: 401", (await conversar(null, { conversa: part, respostaId: novaId() })).status === 401);
v("chat na conversa dos outros: recusado", !(await conversar(x, { conversa: part, respostaId: novaId(), mensagemId: novaId(), texto: "oi" })).ok);
v("chat com lixo: 400", (await conversar(x, "x")).status === 400);
v("texto sem login: recusado", !(await pegar("/api/texto", null, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).ok);
const saldo = async (ws) => { const { data: w } = await db.from("workspaces").select("plan_credits,extra_credits").eq("id", ws).single(); return w.plan_credits + w.extra_credits; };
{ const antes = await saldo(a.ws), id = novaId(), msg = novaId(), p = { conversa: part, respostaId: id, mensagemId: msg, texto: "Olá" };
  const r = await conversar(a, p); const t = await r.text(); v("chat responde", r.ok && t.length > 10, t); v("chat cobra 10", antes - (await saldo(a.ws)) === 10);
  const { data: g } = await db.from("messages").select("body,status").eq("id", id).single(); v("resposta fica guardada igual", g?.status === "done" && g.body === t, g);
  const r2 = await conversar(a, p); await r2.text(); v("repetir o mesmo pedido não cobra", !r2.ok && antes - (await saldo(a.ws)) === 10, `${r2.status}`);
  const duas = await Promise.all([0, 1, 2].map(async () => { const q = await conversar(a, { conversa: part, respostaId: novaId(), mensagemId: novaId(), texto: "juntas" }); await q.text(); return q.ok; }));
  console.log("   três mensagens ao mesmo tempo, aceitas:", duas.filter(Boolean).length, "cobrado:", antes - (await saldo(a.ws)));
  v("cobrança bate com as respostas", antes - (await saldo(a.ws)) === 10 + 10 * duas.filter(Boolean).length);
  await db.from("workspaces").update({ plan_credits: 3, extra_credits: 0 }).eq("id", a.ws);
  const s3 = await conversar(a, { conversa: part, respostaId: novaId(), mensagemId: novaId(), texto: "sem saldo" }); v("sem créditos: aviso claro", /créditos acabaram/.test(await s3.text()) && (await saldo(a.ws)) === 3);
  await db.from("workspaces").update({ plan_credits: 12000 }).eq("id", a.ws); }
const arq = (await db.from("files").select("id,storage_path").eq("workspace_id", a.ws).limit(1).single()).data;
await db.storage.from("fotos").upload(`${a.eu}/seg`, new Blob(["x"], { type: "image/png" }), { contentType: "image/png" }); await db.from("profiles").update({ avatar_path: `${a.eu}/seg` }).eq("id", a.eu);
v("foto: o próprio vê", (await pegar(`/api/foto/${a.eu}`, a)).status === 200); v("foto dos outros: 404", (await pegar(`/api/foto/${a.eu}`, x)).status === 404); v("foto sem login: nada", (await pegar(`/api/foto/${a.eu}`)).status !== 200); v("foto com lixo: 404", (await pegar("/api/foto/x", a)).status === 404); await db.storage.from("fotos").remove([`${a.eu}/seg`]);
v("arquivo dos outros: 404", (await pegar(`/api/arquivos/${arq.id}`, x)).status === 404);
v("arquivo sem login: nada", (await pegar(`/api/arquivos/${arq.id}`)).status !== 200 && !/storage/.test((await pegar(`/api/arquivos/${arq.id}`)).headers.get("location") ?? ""));
for (const [u, segredo] of [[`/projetos/${a.ids.aurora}`, "Padaria Aurora"], [`/documentos/${a.ids.d1}`, "Proposta"], [`/conversas/${part}`, "Particular"]]) { const t = await (await pegar(u, x)).text(); const proprio = u.startsWith("/conversas"); v(`${u.split("/")[1]} dos outros não abre`, /não (existe|encontr)|404/i.test(t) && (!proprio || !t.includes(segredo)), t.slice(0, 200)); }
for (const d of ["https://mal.example", "//mal.example", "/\\mal.example", "javascript:alert(1)"]) { const r = await pegar(`/auth/confirmar?token_hash=x&type=email&destino=${encodeURIComponent(d)}`); v("abrir o link de e-mail não leva a lugar nenhum", r.status === 200 && !r.headers.get("location"), `${r.status}`); }
const cab = (await pegar("/entrar")).headers; for (const h of ["x-frame-options", "x-content-type-options", "content-security-policy", "referrer-policy"]) v(`cabeçalho ${h}`, cab.get(h));
v("outro site não dispara ação", !(await pegar("/configuracoes", a, { method: "POST", headers: { origin: "https://mal.example", "next-action": "00".repeat(21) }, body: "[]" })).ok);

/* 6. Créditos ao mesmo tempo */
{ const p = await pessoa("Cred", mail("cred")), ws = await espaco("Cred", [[p, "admin"]]); await db.from("workspaces").update({ plan_credits: 30, extra_credits: 20 }).eq("id", ws);
  const r = await Promise.all(Array.from({ length: 20 }, () => db.rpc("spend_credits", { p_ws: ws, p_user: p, p_amount: 10, p_kind: "chat", p_key: novaId() })));
  v("20 gastos juntos, saldo para 5", r.filter((y) => !y.error).length === 5 && (await saldo(ws)) === 0);
  const k = novaId(); await db.rpc("add_credits", { p_ws: ws, p_amount: 100, p_key: "c" + k }); await Promise.all([1, 2, 3].map(() => db.rpc("spend_credits", { p_ws: ws, p_user: p, p_amount: 10, p_kind: "chat", p_key: k })));
  v("mesma chave cobra uma vez", (await saldo(ws)) === 90, String(await saldo(ws)));
  await Promise.all([1, 2, 3].map(() => db.rpc("refund_credits", { p_ws: ws, p_key: k }))); v("devolve uma vez", (await saldo(ws)) === 100, String(await saldo(ws))); }

/* 7. Stripe */
{ const p = await pessoa("Pag", mail("pag")), ws = await espaco("Pag", [[p, "admin"]]), cus = `cus_${R}`, sub = `sub_${R}`; await db.from("workspaces").update({ plan: "gratis", seat_limit: 1, plan_credits: 500, extra_credits: 0, stripe_customer_id: cus, stripe_subscription_id: null, stripe_event_at: null }).eq("id", ws);
  const seg = process.env.STRIPE_WEBHOOK_SECRET, T = Math.floor(Date.now() / 1000); let n = 0;
  const mandar = async (type, object, o = {}) => { const ev = JSON.stringify({ id: o.id ?? `evt_${R}_${++n}`, object: "event", type, created: o.em ?? T + n, data: { object }, api_version: "2026-01-01" }); return (await fetch(`${B}/api/webhooks/stripe`, { method: "POST", headers: { "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload: ev, secret: o.seg ?? seg, timestamp: o.ts }) }, body: ev })).status; };
  const w = async () => (await db.from("workspaces").select("*").eq("id", ws).single()).data;
  const compra = { id: `cs_${R}`, object: "checkout.session", mode: "payment", payment_status: "paid", customer: cus, metadata: { workspace_id: ws, creditos: "2000" } };
  v("assinatura falsa: 400", (await mandar("checkout.session.completed", compra, { seg: "whsec_errado" })) === 400);
  v("aviso antigo regravado: 400", (await mandar("checkout.session.completed", compra, { ts: T - 3600 })) === 400);
  v("sem assinatura: 400", (await fetch(`${B}/api/webhooks/stripe`, { method: "POST", body: "{}" })).status === 400);
  v("nada mudou", (await w()).extra_credits === 0);
  v("compra: 200", (await mandar("checkout.session.completed", compra, { id: `evt_${R}_c` })) === 200); v("compra soma 2000", (await w()).extra_credits === 2000);
  await mandar("checkout.session.completed", compra, { id: `evt_${R}_c` }); await mandar("checkout.session.async_payment_succeeded", compra); v("aviso repetido não soma de novo", (await w()).extra_credits === 2000);
  await mandar("checkout.session.completed", { ...compra, id: `cs2_${R}`, payment_status: "unpaid" }); v("boleto não pago não soma", (await w()).extra_credits === 2000);
  await mandar("checkout.session.completed", { ...compra, id: `cs3_${R}`, metadata: { workspace_id: ws, creditos: "999999" } }); v("pacote inventado não soma", (await w()).extra_credits === 2000);
  const ass = (status, o = {}) => ({ id: sub, object: "subscription", customer: cus, status, cancel_at: null, cancel_at_period_end: false, metadata: { workspace_id: ws }, items: { data: [{ current_period_end: T + 2592000 }] }, ...o });
  await mandar("customer.subscription.created", ass("incomplete")); v("assinatura incompleta não libera", (await w()).plan === "gratis");
  await mandar("customer.subscription.updated", ass("active"), { em: T + 100 }); let z = await w(); v("assinatura paga libera o plano", z.plan === "estudio" && z.seat_limit === 5 && z.stripe_subscription_id === sub, z);
  const fat = { id: `in_p${R}`, object: "invoice", status: "paid", customer: cus, billing_reason: "subscription_create", amount_paid: 8900, amount_due: 8900, currency: "brl", created: T, hosted_invoice_url: "https://invoice.stripe.com/x", lines: { data: [{ period: { end: T + 2592000 } }] } };
  await mandar("invoice.paid", fat); await db.rpc("spend_credits", { p_ws: ws, p_user: p, p_amount: 10, p_kind: "chat", p_key: novaId() }); await mandar("invoice.paid", fat); z = await w(); v("fatura põe 12.000 créditos uma vez só", z.plan_credits === 11990, String(z.plan_credits));
  v("fatura aparece uma vez", (await db.from("invoices").select("id").eq("workspace_id", ws)).data.length === 1);
  await mandar("invoice.payment_failed", { ...fat, id: `in_f${R}`, status: "open", billing_reason: "subscription_cycle" }); z = await w(); v("cartão recusado marca atraso e avisa", z.plan_status === "past_due" && (await db.from("notifications").select("id").eq("workspace_id", ws)).data.length >= 1);
  await mandar("customer.subscription.updated", ass("active", { cancel_at_period_end: true }), { em: T + 200 }); z = await w(); v("cancelada vale até o fim", z.plan === "estudio" && !!z.plan_ends_at);
  await mandar("customer.subscription.deleted", ass("canceled"), { em: T + 300 }); z = await w(); v("no fim volta ao grátis", z.plan === "gratis" && !z.stripe_subscription_id && z.extra_credits === 2000);
  await mandar("customer.subscription.updated", ass("active"), { em: T + 250 }); v("aviso atrasado não reativa", (await w()).plan === "gratis");
  v("cliente desconhecido não quebra", (await mandar("invoice.paid", { ...fat, id: `in_z${R}`, customer: "cus_ninguem" })) === 200); }

/* 8. Tarefas */
{ const cron = (n, s) => fetch(`${B}/api/tarefas/${n}`, { headers: s ? { authorization: `Bearer ${s}` } : {} });
  v("tarefa sem senha: 401", (await cron("creditos")).status === 401); v("tarefa com senha errada: 401", (await cron("creditos", "x")).status === 401); v("tarefa que não existe: 404", (await cron("constructor", process.env.CRON_SECRET)).status === 404);
  const p = await pessoa("Tar", mail("tar")), ws = await espaco("Tar", [[p, "admin"]]); await db.from("workspaces").update({ plan: "gratis", plan_credits: 3, credits_reset_at: new Date(Date.now() - 1000).toISOString() }).eq("id", ws);
  for (let i = 0; i < 2; i++) { const r = await cron("creditos", process.env.CRON_SECRET); v("renovar créditos", r.ok, await r.text()); } const { data: w } = await db.from("workspaces").select("*").eq("id", ws).single(); v("crédito grátis renovado", w.plan_credits === 500 && Date.parse(w.credits_reset_at) > Date.now(), w);
  const k = novaId(); await db.rpc("spend_credits", { p_ws: ws, p_user: p, p_amount: 10, p_kind: "chat", p_key: k }); const { data: c } = await db.from("conversations").insert({ workspace_id: ws, created_by: p, title: "x" }).select("id").single(); const { error: em } = await db.from("messages").insert({ workspace_id: ws, conversation_id: c.id, author: "ia", body: "", status: "streaming", charge_key: k, created_at: new Date(Date.now() - 7200_000).toISOString() }); v("resposta presa criada", !em, em);
  const l = await cron("limpeza", process.env.CRON_SECRET); v("limpeza", l.ok, await l.text()); v("resposta presa devolve créditos", (await saldo(ws)) === 500, String(await saldo(ws)));
  const rs = await cron("resumo", process.env.CRON_SECRET); v("resumo semanal", rs.ok, await rs.text());
  v("execuções ficam registradas", (await db.from("job_runs").select("id").limit(1)).data.length === 1); }

/* 9. Ler sites de fora sem virar ponte para a rede de dentro */
registerHooks({ resolve: (e, c, n) => e === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : n(e.startsWith("@/") ? pathToFileURL(A + e.slice(2) + ".ts").href : /^\.\/[a-z-]+$/.test(e) && c.parentURL?.includes("/lib/") && !c.parentURL.includes("node_modules") ? e + ".ts" : e, c) });
const { lerSite, ipPublico } = await import(A + "lib/servidor/site.ts");
for (const i of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"]) v(`interno: ${i}`, !ipPublico(i));
for (const i of ["8.8.8.8", "2606:4700::1111"]) v(`público: ${i}`, ipPublico(i));
for (const u of ["http://127.0.0.1", "http://localhost", "http://2130706433", "http://0x7f.1", "http://[::1]", "http://[::ffff:7f00:1]", "http://169.254.169.254/latest", "file:///etc/passwd", "http://u:s@example.com", "http://example.com:22", "ftp://example.com"]) { let passou = false; try { await lerSite(u); passou = true; } catch {} v(`bloqueia ${u}`, !passou); }

if (process.env.CODIGOS) for (const [c, l] of Object.entries(codigos)) console.log(c, l.length, c === "42501" ? "" : l.slice(0, 6).join(" | "));
await faxina(); console.log({ ok, ruim }); process.exit(ruim ? 1 : 0);
