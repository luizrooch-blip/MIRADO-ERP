// Contas do começo ao fim, com os e-mails da caixa local (Mailpit).
import { chromium } from "playwright-core";
import { B, R, cena, db, faxina, pessoa, cookiesDe } from "./gente.mjs";
// Rodadas seguidas batem nos limites por hora do próprio app: aqui eles começam do zero.
await db.from("rate_hits").delete().gte("started_at", "2000-01-01");
const b = await chromium.launch({ executablePath: process.argv[2] });
let ok = 0, ruim = 0;
const nova = async (cookies = []) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR", reducedMotion: "reduce", acceptDownloads: true }); if (cookies.length) await c.addCookies(cookies); const p = await c.newPage(); p.setDefaultTimeout(12000); p.erros = []; p.on("pageerror", (e) => p.erros.push(String(e).slice(0, 500))); return p; };
const ver = (p, x) => p.getByText(x).first().waitFor();
const B_ = (p, n, o = {}) => p.getByRole("button", { name: n, ...o });
const pronto = (p) => p.locator("form button[type=submit]").first().waitFor();
const ir = async (p, u) => { await p.goto(B + u); await pronto(p); };
const em = (n) => `${n}-${R}@teste.example`;
const SENHA = "Senha-de-teste-1", NOVA = "Outra-senha-de-teste-2";
async function carta(para, assunto, n = 1) { for (let i = 0; i < 40; i++) { const r = await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`)).json(); const l = r.messages.filter((m) => m.Subject.includes(assunto)); if (l.length >= n) { const m = await (await fetch(`${process.env.MAILPIT_URL}/api/v1/message/${l[0].ID}`)).json(); return m.HTML.match(/href="([^"]+)"/)[1].replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(c)); } await new Promise((k) => setTimeout(k, 250)); } const r = await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${para}"`)}`)).json(); throw new Error(`sem e-mail "${assunto}" para ${para}; chegaram: ${r.messages.map((m) => m.Subject)}`); }
const seguir = async (p, link) => { await p.goto(link); await B_(p, /^(Confirmar e-mail|Continuar)$/).click(); };
const entrar = async (p, e, s, u = "/entrar") => { if (u) await ir(p, u); await pronto(p); await p.getByLabel("E-mail").fill(e); await p.getByLabel("Senha").fill(s); await B_(p, "Entrar").click(); };
async function t(nome, f) { if (process.env.FILTRO && !new RegExp(process.env.FILTRO).test(nome)) return; const abertas = []; const abrir = async (c) => { const p = await nova(c); abertas.push(p); return p; }; try { await f(abrir); for (const p of abertas) if (p.erros.length) throw new Error("erro na página: " + p.erros.join(" || ")); ok++; console.log("ok  ", nome); } catch (e) { ruim++; console.log("FALHA", nome, "\n     ", String(e.message).slice(0, 700)); for (const [i, p] of abertas.entries()) { console.log("      em", p.url()); await p.screenshot({ path: `${process.env.TMPDIR ?? "/tmp/"}conta-${ruim}-${i}.png` }).catch(() => {}); } } for (const p of abertas) await p.context().close(); }

await t("cadastro, confirmação e primeiro espaço", async (abrir) => {
  const p = await abrir(), e = em("nova");
  await ir(p, "/criar-conta"); await p.getByLabel("Nome").fill("Nina Prado"); await p.getByLabel("E-mail").fill(e); await p.getByLabel("Senha").fill("curta"); await B_(p, "Criar conta").click(); await ver(p, "pelo menos 8 caracteres.");
  await p.getByLabel("Senha").fill(SENHA); await B_(p, "Criar conta").click(); await ver(p, "Confira seu e-mail");
  const q = await abrir(); await entrar(q, e, SENHA); await ver(q, "Confirme seu e-mail pelo link");
  const link = await carta(e, "Confirme"); await seguir(p, link); await p.waitForURL("**/comecar"); await pronto(p); await p.getByLabel("Nome do espaço").fill("Ateliê da Nina"); await B_(p, "Começar").click(); await p.waitForURL(B + "/"); await ver(p, "Nina Prado"); await ver(p, "Ateliê da Nina");
  await seguir(q, link); await ver(q, "Este link não vale mais");
  const r = await abrir(); await ir(r, "/criar-conta"); await r.getByLabel("Nome").fill("Outra"); await r.getByLabel("E-mail").fill(e); await r.getByLabel("Senha").fill(NOVA); await B_(r, "Criar conta").click(); await ver(r, "Confira seu e-mail"); await entrar(r, e, NOVA); await ver(r, "não conferem");
});
await t("esqueci a senha", async (abrir) => {
  const s = await cena("esq", true), velho = await abrir(s.cookies); await velho.goto(B + "/configuracoes"); await velho.getByRole("heading", { name: "Configurações" }).waitFor();
  await velho.goto(B + "/nova-senha"); await pronto(velho); await velho.getByLabel("Senha nova").fill(NOVA); await B_(velho, "Salvar senha").click(); await ver(velho, "O link venceu");
  const p = await abrir(); await ir(p, "/esqueci"); await p.getByLabel("E-mail").fill(em("ninguem")); await B_(p, "Enviar link").click(); await ver(p, "Confira seu e-mail");
  await ir(p, "/esqueci"); await p.getByLabel("E-mail").fill(s.email); await B_(p, "Enviar link").click(); await ver(p, "Confira seu e-mail");
  await seguir(p, await carta(s.email, "senha")); await p.waitForURL("**/nova-senha"); await pronto(p); await p.getByLabel("Senha nova").fill(NOVA); await B_(p, "Salvar senha").click(); await p.waitForURL(B + "/"); await ver(p, "Marina Duarte");
  await p.goto(B + "/nova-senha"); await pronto(p); await p.getByLabel("Senha nova").fill(SENHA); await B_(p, "Salvar senha").click(); await ver(p, "O link venceu");
  await velho.goto(B + "/projetos"); await velho.waitForURL("**/entrar**");
  const q = await abrir(); await entrar(q, s.email, process.env.SEMENTE_SENHA); await ver(q, "não conferem"); await q.getByLabel("Senha").fill(NOVA); await B_(q, "Entrar").click(); await q.waitForURL(B + "/");
});
await t("convite, conta nova e papel de leitor", async (abrir) => {
  const s = await cena("conv"), a = await abrir(s.cookies), e = em("convidada"); await a.goto(B + "/equipe"); await a.waitForTimeout(1200); await B_(a, "Convidar pessoa").click(); await a.getByLabel("E-mail").fill(e); await a.getByRole("dialog").getByLabel("Papel").selectOption("leitor"); await B_(a, "Convidar", { exact: true }).click(); await ver(a, "5 de 5 lugares");
  const link = await carta(e, "Estúdio Jabuti");
  const x = await cena("convx", true), intruso = await abrir(x.cookies); await intruso.goto(link); await ver(intruso, "Este convite é para outro e-mail");
  const p = await abrir(); await p.goto(link); await ver(p, "Entre em Estúdio Jabuti"); await p.getByRole("link", { name: "Criar conta" }).click(); await pronto(p); await p.getByLabel("Nome").fill("Cora Lima"); await p.getByLabel("E-mail").fill(e); await p.getByLabel("Senha").fill(SENHA); await B_(p, "Criar conta").click(); await ver(p, "Confira seu e-mail");
  await seguir(p, await carta(e, "Confirme")); await p.waitForURL("**/convite/**"); await p.waitForTimeout(800); await B_(p, "Aceitar convite").click(); await p.waitForURL(B + "/"); await ver(p, "Cora Lima"); await ver(p, "Estúdio Jabuti");
  await p.goto(B + "/projetos"); await p.waitForTimeout(1200); const novo = B_(p, "Novo projeto"); if (await novo.count()) { await novo.first().click(); await p.getByRole("dialog").getByLabel("Nome").fill("Não devia"); await p.getByRole("dialog").getByRole("button", { name: "Criar projeto" }).click(); await ver(p, "só de leitura"); }
  await p.goto(B + "/equipe"); await ver(p, "Caio Prado"); if (await B_(p, "Convidar pessoa").count()) throw new Error("leitor vê Convidar"); if (await p.getByLabel(/^Papel de/).count()) throw new Error("leitor muda papel");
  await p.goto(B + "/cobranca"); await p.waitForTimeout(1500); console.log("      cobrança do leitor:", (await p.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 200));
  await intruso.goto(link); await ver(intruso, "Este convite não vale mais");
  await a.goto(B + "/equipe"); await ver(a, "Cora Lima");
});
await t("trocar senha e sair de tudo", async (abrir) => {
  const s = await cena("troca", true), p = await abrir(s.cookies), q = await abrir(await cookiesDe(s.email)); await p.goto(B + "/configuracoes"); await p.waitForTimeout(1200); await p.getByRole("tab", { name: "Segurança" }).click(); await p.getByLabel("Senha atual").fill("errada-errada"); await p.getByLabel("Senha nova").fill(NOVA); await B_(p, "Trocar senha").click(); await ver(p, "A senha atual não confere"); await p.getByLabel("Senha atual").fill(process.env.SEMENTE_SENHA); await p.getByLabel("Senha nova").fill(NOVA); await B_(p, "Trocar senha").click(); await ver(p, "Senha trocada"); await p.reload(); await ver(p, "Marina Duarte");
  await q.goto(B + "/projetos"); await q.waitForURL("**/entrar**");
  const r = await abrir(); await entrar(r, s.email, NOVA); await r.waitForURL(B + "/"); await p.waitForTimeout(800); await p.getByRole("tab", { name: "Segurança" }).click(); await B_(p, "Sair de tudo").click(); await p.waitForURL("**/entrar"); await r.goto(B + "/projetos"); await r.waitForURL("**/entrar**"); await entrar(r, s.email, NOVA); await r.waitForURL((u) => !u.pathname.startsWith("/entrar"));
});
await t("trocar e-mail pede os dois lados", async (abrir) => {
  const s = await cena("mail", true), p = await abrir(s.cookies), n = em("mailnovo"); await p.goto(B + "/configuracoes"); await p.waitForTimeout(1200); await B_(p, "Trocar e-mail").click(); await p.getByLabel("E-mail novo").fill(n); await p.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA); await B_(p, "Enviar links").click(); await ver(p, "Confira os dois e-mails");
  await seguir(p, await carta(s.email, "e-mail")); await p.waitForTimeout(1500); let u = (await db.auth.admin.getUserById(s.eu)).data.user; if (u.email !== s.email) throw new Error("trocou só com um lado"); await seguir(p, await carta(n, "e-mail")); await p.waitForTimeout(1500); u = (await db.auth.admin.getUserById(s.eu)).data.user; if (u.email !== n) throw new Error("não trocou: " + u.email);
});
await t("excluir conta", async (abrir) => {
  const s = await cena("exc"), p = await abrir(s.cookies); const abrirModal = async (pg) => { await pg.goto(B + "/configuracoes"); await pg.waitForTimeout(1200); await pg.getByRole("tab", { name: "Segurança" }).click(); await B_(pg, "Excluir conta").click(); };
  await abrirModal(p); await p.getByLabel("Sua senha").fill("errada-errada"); await B_(p, "Excluir para sempre").click(); await ver(p, "A senha atual não confere"); await p.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA); await B_(p, "Excluir para sempre").click(); await ver(p, "Só você administra");
  await db.from("memberships").delete().eq("workspace_id", s.ws).neq("user_id", s.eu);
  const c = `${s.ws}/${crypto.randomUUID()}`; const { error: eu } = await db.storage.from("arquivos").upload(c, new Blob(["x"], { type: "text/plain" }), { contentType: "text/plain" }); if (eu) throw eu; await db.from("files").insert({ workspace_id: s.ws, created_by: s.eu, name: "x.txt", kind: "outro", mime: "text/plain", size_bytes: 1, storage_path: c, status: "pronto" });
  await abrirModal(p); await p.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA); await B_(p, "Excluir para sempre").click(); await p.waitForURL("**/entrar", { timeout: 20000 });
  for (const [tb, col, v] of [["profiles", "id", s.eu], ["workspaces", "id", s.ws], ["messages", "workspace_id", s.ws], ["files", "workspace_id", s.ws], ["credit_entries", "workspace_id", s.ws]]) if ((await db.from(tb).select(col).eq(col, v)).data.length) throw new Error("sobrou em " + tb);
  if ((await db.storage.from("arquivos").list(s.ws)).data.length) throw new Error("sobrou arquivo"); await entrar(p, s.email, process.env.SEMENTE_SENHA, null); await ver(p, "não conferem");
  const t2 = await cena("exc2"), colega = await pessoa("Segundo", em("seg2")); await db.from("memberships").insert({ workspace_id: t2.ws, user_id: colega, role: "admin" }); const pc = (await db.from("conversations").insert({ workspace_id: t2.ws, created_by: t2.eu, title: "Minha" }).select("id").single()).data.id; const q = await abrir(t2.cookies); await abrirModal(q); await q.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA); await B_(q, "Excluir para sempre").click(); await q.waitForURL("**/entrar", { timeout: 20000 });
  if ((await db.from("conversations").select("id").eq("id", pc)).data.length) throw new Error("sobrou conversa"); if (!(await db.from("workspaces").select("id").eq("id", t2.ws)).data.length) throw new Error("apagou espaço dos outros");
});
await t("muitas senhas erradas travam", async (abrir) => { const p = await abrir(), e = em("trava"); await ir(p, "/entrar"); await p.getByLabel("E-mail").fill(e); for (let i = 0; i < 9; i++) { await p.getByLabel("Senha").fill("errada" + i); await B_(p, "Entrar").click(); await p.waitForTimeout(700); } await ver(p, "Muitas tentativas seguidas"); });
await t("enviar e baixar arquivo", async (abrir) => {
  const s = await cena("arq"), p = await abrir(s.cookies); await p.goto(B + "/arquivos"); await p.waitForTimeout(1500); const pedacos = (n, nome, tipo) => ({ name: nome, mimeType: tipo, buffer: Buffer.from(n) });
  await p.locator("input[type=file]").setInputFiles(pedacos("conteúdo de teste", "notas.txt", "text/plain")); await ver(p, "1 arquivo enviado"); const [d] = await Promise.all([p.waitForEvent("download"), p.getByLabel("Baixar notas.txt").click()]); const fs = await import("node:fs"); if (fs.readFileSync(await d.path(), "utf8") !== "conteúdo de teste") throw new Error("baixou diferente");
  await p.locator("input[type=file]").setInputFiles(pedacos("<script>alert(1)</script>", "pagina.html", "text/html")); await ver(p, "é de um tipo que não aceitamos");
  await db.from("workspaces").update({ storage_limit_bytes: 10 }).eq("id", s.ws); await p.locator("input[type=file]").setInputFiles(pedacos("x".repeat(100), "grande.txt", "text/plain")); await ver(p, "O espaço para arquivos acabou");
});
await t("pagar sem Stripe ligado avisa", async (abrir) => { const s = await cena("pagar"), p = await abrir(s.cookies); await p.goto(B + "/cobranca"); await p.waitForTimeout(1500); const bt = p.locator("main").getByRole("button"); await bt.filter({ hasText: "Comprar" }).first().click(); await ver(p, "O pagamento ainda não foi ligado neste app"); });
await faxina(); await b.close(); console.log({ ok, ruim });
