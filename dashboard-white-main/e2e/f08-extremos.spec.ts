import { createHash, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { abrir, codigo, comDuasEtapas, contar, db, expect, LONGO, REDE, saldo, semFalhaDeAcesso, semInternet, sobra, test } from "./base";

const janela = (p: Page) => p.getByRole("dialog");
const chaveLink = (p: Page) => p.getByRole("switch", { name: "Link público" });
const texto = (p: Page) => p.getByLabel("Texto do documento");
/** Segura a resposta da IA até a pessoa soltar. */
async function segurarIA(page: Page) { let soltar = () => {}; const espera = new Promise<void>((r) => { soltar = r; }); await page.route("**/api/texto", async (r) => { await espera; await r.continue(); }); return () => soltar(); }

test.describe("Documento: extremos", () => {
  test("F08-E3 ligar o link em duas abas dá o mesmo endereço", async ({ page, s }) => {
    const rota = `/documentos/${s.ids.d1}`, b = await page.context().newPage(); await abrir(page, s, rota); await abrir(b, s, rota);
    for (const p of [page, b]) { await p.getByRole("button", { name: "Compartilhar" }).click(); await expect(chaveLink(p)).not.toBeChecked(); }
    await chaveLink(page).click(); const url = await page.getByLabel("Endereço").inputValue();
    await chaveLink(b).click(); await expect(b.getByLabel("Endereço")).toHaveValue(url);
  });
  test("F08-E4 colega salva enquanto a IA escreve: nada se perde", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); const soltar = await segurarIA(page); await page.getByRole("button", { name: "Continuar" }).click();
    const { data: d } = await db.from("documents").select("revision").eq("id", s.ids.d1).single(); await db.from("documents").update({ body: "TEXTO DO COLEGA", revision: d.revision + 1 }).eq("id", s.ids.d1);
    await page.getByRole("button", { name: /^Fontes/ }).click(); await page.getByRole("switch", { name: "Tom de voz da padaria" }).click(); await expect.poll(() => contar("document_sources", s.ws, { document_id: s.ids.d1 })).toBe(2); await page.waitForTimeout(800); await page.keyboard.press("Escape");
    soltar(); await expect(texto(page)).toHaveValue(/continuaria/); await page.getByRole("button", { name: "Salvar" }).click(); await page.waitForTimeout(1500);
    expect((await db.from("documents").select("body").eq("id", s.ids.d1).single()).data.body).toContain("TEXTO DO COLEGA");
  });
  test("F08-E5 recuperar uma versão enquanto a IA escreve não se perde", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); const soltar = await segurarIA(page); await texto(page).fill("rascunho de agora"); await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("button", { name: "Versões" }).click(); const volta = page.getByRole("button", { name: "Voltar para esta versão" }); await expect(volta).toBeVisible();
    if (await volta.isEnabled()) { await volta.click(); const recuperada = await texto(page).inputValue(); soltar(); await page.waitForTimeout(2000); expect(await texto(page).inputValue()).toContain(recuperada.slice(0, 40)); } else soltar();
  });
  test("F08-E6 excluir o documento derruba o link público", async ({ page, s, browser }) => {
    const c = "e".repeat(20) + Math.random().toString(36).slice(2).padEnd(12, "0").slice(0, 12); expect((await db.from("documents").update({ share_token: c }).eq("id", s.ids.d1)).error).toBeNull();
    const fora = await browser.newContext(), f = await fora.newPage(); await f.goto(`/compartilhado/${c}`); await expect(f.getByRole("heading", { level: 1 })).toBeVisible();
    await abrir(page, s, "/arquivos"); const linha = page.getByRole("row", { name: /Proposta/ }).first(); await linha.getByRole("checkbox").check(); await page.getByRole("button", { name: "Excluir" }).click(); await janela(page).getByRole("button", { name: "Excluir" }).click(); await expect(page.getByText("1 arquivo excluído")).toBeVisible();
    await f.reload(); await expect(f.getByText("Este link não vale mais")).toBeVisible(); await fora.close();
  });
  test("F08-E7 página pública: texto estranho aparece como texto, e cabe no celular", async ({ s, browser }) => {
    const c = "p".repeat(20) + Math.random().toString(36).slice(2).padEnd(12, "0").slice(0, 12), t = `<script>window.x=1</script> <b>oi</b> 👩🏽‍🚀 ção\n\n${LONGO}${LONGO}\n` + "linha\n".repeat(3000);
    await db.from("documents").update({ share_token: c, body: t }).eq("id", s.ids.d1); await db.from("files").update({ name: LONGO }).eq("id", s.ids.d1);
    const fora = await browser.newContext({ viewport: { width: 360, height: 640 } }), f = await fora.newPage(); const r = await f.goto(`/compartilhado/${c}`, { waitUntil: "networkidle" }); expect(r!.status()).toBe(200); await expect(f.getByText("<b>oi</b>", { exact: false })).toBeVisible(); expect(await f.evaluate(() => (window as unknown as { x?: number }).x)).toBeUndefined(); expect(await sobra(f)).toBeLessThanOrEqual(0); await semFalhaDeAcesso(f);
    for (const ruim of ["", "x", "../x", "%00", c + "a"]) { const q = await f.goto(`/compartilhado/${ruim}`); expect(q!.status(), ruim).toBeLessThan(500); } await fora.close();
  });
  test("F08-E8 sessão vencida: o link e as fontes avisam e voltam atrás", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); await texto(page).fill("não perca"); await page.getByRole("button", { name: /^Fontes/ }).click(); await page.context().clearCookies(); await page.getByRole("switch", { name: "Tom de voz da padaria" }).click(); await expect(page.getByText("Sua sessão acabou", { exact: false })).toBeVisible(); await expect(page.getByRole("switch", { name: "Tom de voz da padaria" })).not.toBeChecked(); await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Compartilhar" }).click(); await chaveLink(page).click(); await expect(chaveLink(page)).not.toBeChecked(); await page.keyboard.press("Escape"); await expect(texto(page)).toHaveValue("não perca");
  });
  test.describe("sem rede", () => {
    test.use({ aceitos: [REDE] });
    test("F08-E9 sem internet: link, fontes, foto e arquivar avisam e não mentem", async ({ page, s }) => {
      const avisou = async () => { await expect(page.getByText("Sem conexão").first()).toBeVisible(); await expect(page.getByText("Sem conexão")).toHaveCount(0, { timeout: 9000 }); };
      await abrir(page, s, `/documentos/${s.ids.d1}`); await semInternet(page); await page.getByRole("button", { name: /^Fontes/ }).click(); const f = page.getByRole("switch", { name: "Tom de voz da padaria" }); await f.click(); await avisou(); await expect(f).not.toBeChecked(); await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Compartilhar" }).click(); await chaveLink(page).click(); await avisou(); await expect(chaveLink(page)).not.toBeChecked(); await page.keyboard.press("Escape");
      await page.goto("/configuracoes", { waitUntil: "networkidle" }); await page.locator("main input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 20, height: 600 } }) }); await avisou(); await expect(page.getByRole("button", { name: "Enviar foto" })).toBeEnabled();
      await page.goto(`/projetos/${s.ids.aurora}`, { waitUntil: "networkidle" }); await page.getByRole("tab", { name: "Configurações" }).click(); await page.getByRole("button", { name: "Arquivar projeto" }).click(); await avisou(); await expect(page.getByRole("button", { name: "Arquivar projeto" })).toBeEnabled();
    });
  });
  test("F08-E10 rede lenta: clicar várias vezes no link cria um só", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); await page.getByRole("button", { name: "Compartilhar" }).click(); let posts = 0; await page.route("**/documentos/**", async (r) => { if (r.request().method() === "POST") { posts++; await new Promise((k) => setTimeout(k, 1200)); } await r.continue(); });
    await chaveLink(page).click(); await chaveLink(page).click({ force: true }).catch(() => {}); await expect(page.getByLabel("Endereço")).toBeVisible(); expect(posts).toBe(1);
  });
  test("F08-E11 só com o teclado: traduzir, desfazer e compartilhar", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); const antes = await texto(page).inputValue(); await page.getByRole("button", { name: "Traduzir" }).focus(); await page.keyboard.press("Enter"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter"); await expect(texto(page)).toHaveValue(/em espanhol|em inglês/);
    const d = page.getByRole("button", { name: "Desfazer" }); await d.focus(); await page.keyboard.press("Enter"); await expect(texto(page)).toHaveValue(antes); expect(await page.evaluate(() => document.activeElement !== document.body), "o foco não some ao desfazer").toBe(true);
    await page.getByRole("button", { name: "Compartilhar" }).focus(); await page.keyboard.press("Enter"); await chaveLink(page).focus(); await page.keyboard.press("Space"); await expect(page.getByLabel("Endereço")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.getByRole("button", { name: "Compartilhar" })).toBeFocused();
  });
});

test.describe("Organização: extremos", () => {
  test("F08-E12 dois projetos com o mesmo nome não confundem os gráficos", async ({ page, s }) => {
    await db.from("projects").update({ name: "Sem projeto" }).eq("workspace_id", s.ws);
    for (const r of ["/uso", "/", "/arquivos", "/conhecimento", "/projetos"]) { await abrir(page, s, r); await expect(page.locator("main h1, main h2").first()).toBeVisible(); }
  });
  test("F08-E13 nomes longos cabem no celular", async ({ page, s }) => {
    test.setTimeout(90_000); await page.setViewportSize({ width: 360, height: 640 });
    for (const [t, c] of [["projects", "name"], ["files", "name"], ["sources", "name"]]) await db.from(t).update({ [c]: LONGO }).eq("workspace_id", s.ws); await db.from("profiles").update({ full_name: LONGO }).eq("id", s.eu); await db.from("sources").update({ location: `https://${LONGO}.example/${LONGO}` }).eq("workspace_id", s.ws);
    for (const r of ["/", "/arquivos", "/conhecimento", "/uso", "/projetos", `/projetos/${s.ids.aurora}`, "/equipe", "/modelos", "/configuracoes", `/documentos/${s.ids.d1}`, `/conversas/${s.ids.c1}`]) {
      await abrir(page, s, r); expect.soft(await sobra(page), r).toBeLessThanOrEqual(0);
      const g = page.getByRole("button", { name: /Ver em (grade|lista)/ }); if (await g.count()) { await g.click(); expect.soft(await sobra(page), `${r} na outra vista`).toBeLessThanOrEqual(0); }
    }
    await abrir(page, s, `/projetos/${s.ids.aurora}`); await page.getByRole("tab", { name: /Pessoas/ }).click(); expect(await sobra(page)).toBeLessThanOrEqual(0);
    await abrir(page, s, `/documentos/${s.ids.d1}`); for (const b of [/^Fontes/, "Compartilhar"]) { await page.getByRole("button", { name: b }).click(); await expect(janela(page)).toBeVisible(); expect.soft(await janela(page).evaluate((d) => d.scrollWidth - d.clientWidth), String(b)).toBeLessThanOrEqual(0); await page.keyboard.press("Escape"); }
  });
  test("F08-E14 quem só lê não vê caixas de marcar nem ações em Arquivos", async ({ page, s }) => {
    await db.from("memberships").update({ role: "admin" }).eq("workspace_id", s.ws).neq("user_id", s.eu); await db.from("memberships").update({ role: "leitor" }).eq("workspace_id", s.ws).eq("user_id", s.eu);
    await abrir(page, s, "/arquivos"); await expect(page.locator("main").getByRole("checkbox")).toHaveCount(0); await page.getByRole("button", { name: "Ver em grade" }).click(); await expect(page.locator("main").getByRole("checkbox")).toHaveCount(0);
    await abrir(page, s, `/projetos/${s.ids.aurora}`); await page.getByRole("tab", { name: /Pessoas/ }).click(); await expect(page.getByRole("button", { name: "Convidar pessoa" })).toHaveCount(0); await expect(page.getByRole("tab", { name: "Configurações" })).toHaveCount(0);
  });
  test("F08-E15 preenchimento automático do navegador não quebra o atalho", async ({ page, s }) => {
    await abrir(page, s, "/configuracoes"); await page.evaluate(() => window.dispatchEvent(new Event("keydown"))); await page.keyboard.press("ControlOrMeta+j"); await page.waitForURL(/\/conversas$/);
  });
  test("F08-E16 o atalho não fecha uma janela aberta e vale no celular", async ({ page, s }) => {
    await abrir(page, s, "/projetos"); await page.getByRole("button", { name: "Novo projeto" }).click(); await page.getByLabel("Nome", { exact: true }).fill("não perca"); await page.keyboard.press("ControlOrMeta+j"); await page.waitForTimeout(500); await expect(page.getByLabel("Nome", { exact: true })).toHaveValue("não perca"); await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 844 }); await page.keyboard.press("ControlOrMeta+j"); await page.waitForURL(/\/conversas$/);
  });
  test("F08-E17 projeto arquivado: a conversa continua, a busca acha, e dá para voltar atrás em outra aba", async ({ page, s }) => {
    const b = await page.context().newPage(); await abrir(b, s, `/projetos/${s.ids.aurora}`); await db.from("projects").update({ archived_at: new Date().toISOString() }).eq("id", s.ids.aurora);
    await b.getByRole("tab", { name: "Configurações" }).click(); await b.getByRole("button", { name: "Arquivar projeto" }).click(); await expect(b.getByRole("button", { name: "Desarquivar" }).first()).toBeVisible();
    const antes = await saldo(s.ws); await abrir(page, s, `/conversas/${s.ids.c1}`); await page.getByLabel("Mensagem", { exact: true }).fill("Continua?"); await page.keyboard.press("Enter"); await expect(page.getByText("Aqui a IA responderia a “Continua”", { exact: false })).toBeVisible(); await expect.poll(() => saldo(s.ws)).toBeLessThan(antes);
    await page.keyboard.press("ControlOrMeta+k"); await page.getByPlaceholder(/Buscar|Ir para/).last().fill("aurora"); await expect(janela(page).getByText("Padaria Aurora").first()).toBeVisible();
  });
  test("F08-E18 sem lugar na equipe, o projeto explica por que não dá para convidar", async ({ page, s }) => {
    await db.from("workspaces").update({ seat_limit: 4 }).eq("id", s.ws); await abrir(page, s, `/projetos/${s.ids.aurora}`); await page.getByRole("tab", { name: /Pessoas/ }).click(); await expect(page.getByRole("button", { name: "Convidar pessoa" })).toBeDisabled(); await expect(page.getByText("Remova alguém para convidar outra pessoa.")).toBeVisible();
  });
  test("F08-E19 filtros que ficam vazios deixam sair", async ({ page, s }) => {
    await abrir(page, s, "/equipe"); await page.getByRole("button", { name: "Convites" }).click(); await page.getByRole("button", { name: /^Remover bento/ }).click(); await janela(page).getByRole("button", { name: "Remover" }).click(); await expect(page.getByText("Pessoa removida")).toBeVisible(); await page.getByRole("button", { name: "Limpar filtros" }).click(); await expect(page.getByRole("row")).toHaveCount(4);
    await abrir(page, s, "/arquivos"); await page.getByLabel("Buscar arquivos").fill("  ENTREVISTA  "); await expect(page.getByRole("row")).toHaveCount(2); await page.getByLabel("Marcar entrevista-botanica.mp3").check(); await page.getByLabel("Buscar arquivos").fill("zzz"); await expect(page.getByRole("button", { name: "Excluir" })).toHaveCount(0);
  });
  test("F08-E20 planilha de uso: nome de projeto não vira fórmula", async ({ page, s }) => {
    await db.from("projects").update({ name: "=HYPERLINK(1)" }).eq("id", s.ids.aurora); await abrir(page, s, "/uso"); const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar CSV" }).click()]); const csv = (await (await import("node:fs/promises")).readFile((await d.path())!)).toString(); expect(csv).toContain("'=HYPERLINK(1)"); expect(csv).not.toContain('"=HYPERLINK');
  });
  test("F08-E27 fechar uma janela devolve o teclado a quem a abriu", async ({ page, s }) => {
    await abrir(page, s, "/projetos"); const novo = page.getByRole("button", { name: "Novo projeto" }); await novo.focus(); await page.keyboard.press("Enter"); await expect(janela(page)).toBeVisible(); await page.keyboard.press("Escape"); await expect(novo).toBeFocused();
    await abrir(page, s, `/conversas/${s.ids.c1}`); const op = page.getByRole("button", { name: /^Opções de/ }).first(); await op.focus(); await page.keyboard.press("Enter"); await page.getByRole("menuitem", { name: "Renomear" }).press("Enter"); await expect(janela(page)).toBeVisible(); await page.keyboard.press("Escape"); await expect(op).toBeFocused();
    const m = page.getByLabel("Mensagem", { exact: true }); await m.focus(); await page.keyboard.press("ControlOrMeta+k"); await expect(janela(page)).toBeVisible(); await page.keyboard.press("Escape"); await expect(m).toBeFocused();
  });
  test("F08-M2 tablet deitado: dá para ler os dias e horários do gráfico de Uso", async ({ page, s }) => {
    await page.setViewportSize({ width: 1024, height: 768 }); await abrir(page, s, "/uso"); const t = page.locator("main figure svg text").first(); await expect(t).toBeVisible();
    expect(await t.evaluate((e) => parseFloat(getComputedStyle(e).fontSize) * (e as SVGGraphicsElement).getScreenCTM()!.a)).toBeGreaterThan(8); expect(await sobra(page)).toBeLessThanOrEqual(0);
  });
  test("F08-N2 PDF com defeito avisa e não vira fonte", async ({ page, s }) => {
    await abrir(page, s, "/arquivos"); for (const [n, c] of [["quebrado.pdf", "%PDF-1.4 nada"], ["falso.pdf", "isto é um texto"]]) { await page.locator("main input[type=file]").setInputFiles({ name: n, mimeType: "application/pdf", buffer: Buffer.from(c) }); await expect(page.getByText(n)).toBeVisible(); }
    const antes = await contar("sources", s.ws); await abrir(page, s, "/conhecimento"); await page.getByRole("button", { name: "Adicionar fonte" }).click(); await janela(page).getByRole("button", { name: "Arquivo" }).click(); await page.getByLabel("Nome", { exact: true }).fill("X");
    for (const n of ["quebrado.pdf", "falso.pdf"]) { await page.getByLabel("Arquivo", { exact: true }).selectOption({ label: n }); await janela(page).getByRole("button", { name: "Adicionar fonte" }).click(); await expect(page.getByText("Não deu para abrir este PDF", { exact: false }).first()).toBeVisible(); await expect(page.getByText("Não deu para abrir este PDF", { exact: false })).toHaveCount(0, { timeout: 9000 }); }
    expect(await contar("sources", s.ws)).toBe(antes);
  });
  test("F08-M1 celular: janelas novas passam na acessibilidade e não sobram", async ({ page, s }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    const olhar = async (q: string) => { await expect(janela(page)).toBeVisible(); await semFalhaDeAcesso(page); expect(await sobra(page), q).toBeLessThanOrEqual(0); expect(await janela(page).evaluate((d) => d.getBoundingClientRect().bottom - innerHeight), `${q}: cabe na altura`).toBeLessThanOrEqual(0); await page.keyboard.press("Escape"); };
    await abrir(page, s, `/documentos/${s.ids.d1}`); for (const b of [/^Fontes/, "Compartilhar"]) { await page.getByRole("button", { name: b }).click(); await olhar(String(b)); }
    await abrir(page, s, `/projetos/${s.ids.aurora}`); await page.getByRole("tab", { name: /Pessoas/ }).click(); await page.getByRole("button", { name: "Convidar pessoa" }).click(); await olhar("convidar");
    await abrir(page, s, "/configuracoes"); await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByRole("button", { name: "Ligar", exact: true }).click(); await page.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA!); await page.getByRole("button", { name: "Continuar" }).click(); await expect(page.getByAltText("Código QR para o aplicativo")).toBeVisible(); await olhar("QR");
  });
});

test.describe("Duas etapas: extremos", () => {
  test("F08-E21 esqueci a senha continua pedindo o código", async ({ page }) => {
    const d = await comDuasEtapas(), { data } = await db.auth.admin.generateLink({ type: "recovery", email: d.email });
    await page.goto(`/auth/confirmar?type=recovery&token_hash=${data.properties.hashed_token}`, { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Continuar" }).click(); await page.waitForURL(/\/verificar/); await page.waitForLoadState("networkidle");
    await page.goto("/nova-senha", { waitUntil: "networkidle" }); if (/nova-senha/.test(page.url())) { await page.getByLabel("Senha nova").fill("Nova-senha-de-teste-9"); await page.getByRole("button", { name: "Salvar senha" }).click(); await page.waitForTimeout(1500); expect(page.url()).not.toBe("http://localhost:3310/"); }
    await page.goto("/verificar?voltar=/nova-senha", { waitUntil: "networkidle" }); await page.getByLabel("Código").fill(codigo(d.chave)); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForURL((u) => u.pathname === "/nova-senha", { waitUntil: "networkidle" }); await page.getByLabel("Senha nova").fill("Nova-senha-de-teste-9"); await page.getByRole("button", { name: "Salvar senha" }).click(); await page.waitForURL("http://localhost:3310/");
  });
  test("F08-E22 convite pede o código antes de aceitar", async ({ page, s }) => {
    const d = await comDuasEtapas(), c = randomUUID(); await db.from("invitations").insert({ workspace_id: s.ws, email: d.email, role: "leitor", invited_by: s.eu, token_hash: createHash("sha256").update(c).digest("hex") });
    await page.context().addCookies(d.cookies); await page.goto(`/convite/${c}`); await page.waitForURL(/\/verificar\?voltar=/); await page.waitForLoadState("networkidle"); await page.getByLabel("Código").fill(codigo(d.chave)); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForURL((u) => u.pathname.startsWith("/convite/"), { waitUntil: "networkidle" }); await page.getByRole("button", { name: "Aceitar convite" }).click(); await page.waitForURL("http://localhost:3310/"); await expect(page.getByText("Estúdio Jabuti").first()).toBeVisible();
  });
  test("F08-E23 trocar a senha, o e-mail e excluir a conta pedem o código", async ({ page }) => {
    test.setTimeout(90_000); const d = await comDuasEtapas(); await page.context().addCookies(d.cookies); await page.goto("/verificar", { waitUntil: "networkidle" }); await page.getByLabel("Código").fill(codigo(d.chave)); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForURL("http://localhost:3310/");
    await page.goto("/configuracoes", { waitUntil: "networkidle" }); await page.locator("main input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await page.screenshot({ clip: { x: 0, y: 0, width: 40, height: 40 } }) }); await expect(page.getByText("Foto salva")).toBeVisible();
    await page.getByRole("tab", { name: "Segurança" }).click(); const nova = "Nova-senha-de-teste-8"; await page.getByLabel("Senha atual").fill(d.senha); await page.getByLabel("Senha nova").fill(nova); await page.getByLabel("Código do aplicativo").fill("000000"); await page.getByRole("button", { name: "Trocar senha" }).click(); await expect(page.getByText("O código não confere.", { exact: false }).first()).toBeVisible();
    await page.getByLabel("Senha atual").fill(d.senha); await page.getByLabel("Senha nova").fill(nova); await page.getByLabel("Código do aplicativo").fill(codigo(d.chave)); await page.getByRole("button", { name: "Trocar senha" }).click(); await expect(page.getByText("Senha trocada")).toBeVisible();
    await page.reload({ waitUntil: "networkidle" }); await expect(page.getByRole("heading", { name: "Configurações" })).toBeVisible(); await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByRole("button", { name: "Excluir conta" }).click(); await janela(page).getByLabel("Sua senha").fill(nova); await janela(page).getByLabel("Código do aplicativo").fill("000000"); await page.getByRole("button", { name: "Excluir para sempre" }).click(); await expect(page.getByText("O código não confere.", { exact: false }).first()).toBeVisible();
    await janela(page).getByLabel("Código do aplicativo").fill(codigo(d.chave)); await page.getByRole("button", { name: "Excluir para sempre" }).click(); await page.waitForURL(/\/entrar/); expect((await db.auth.admin.getUserById(d.eu)).data.user).toBeNull(); expect((await db.storage.from("fotos").list(d.eu)).data).toEqual([]);
  });
  test("F08-E24 recarregar no meio e começar de novo em outra aba", async ({ page, s }) => {
    test.setTimeout(90_000); const comecar = async (p: Page) => { await abrir(p, s, "/configuracoes"); await p.getByRole("tab", { name: "Segurança" }).click(); await p.getByRole("button", { name: "Ligar", exact: true }).click(); await p.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA!); await p.getByRole("button", { name: "Continuar" }).click(); return janela(p).locator("code").innerText(); };
    const a = await comecar(page); const b = await page.context().newPage(); await b.goto("/configuracoes", { waitUntil: "networkidle" }); await b.getByRole("tab", { name: "Segurança" }).click(); await b.getByRole("button", { name: "Ligar", exact: true }).click(); await b.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA!); await b.getByRole("button", { name: "Continuar" }).click(); const chave = await janela(b).locator("code").innerText(); expect(chave).not.toBe(a);
    await page.getByLabel("Código do aplicativo").fill(codigo(a)); await page.getByRole("button", { name: "Ligar verificação" }).click(); await expect(page.getByText("O código não confere", { exact: false }).first()).toBeVisible();
    await b.getByLabel("Código do aplicativo").fill(codigo(chave)); await b.getByRole("button", { name: "Ligar verificação" }).click(); await expect(b.getByText("Verificação em duas etapas ligada")).toBeVisible(); await b.reload({ waitUntil: "networkidle" }); await expect(b.getByRole("heading", { name: "Configurações" })).toBeVisible();
  });
  test("F08-E25 ligar derruba os outros aparelhos até eles passarem pelo código", async ({ page, s, browser }) => {
    const outro = await browser.newContext(), o = await outro.newPage(); await abrir(o, s, "/projetos"); const { cookiesDe } = await import("./base"); await page.context().addCookies((await cookiesDe(s.email)) as typeof s.cookies); await page.goto("/configuracoes", { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByRole("button", { name: "Ligar", exact: true }).click(); await page.getByLabel("Sua senha").fill(process.env.SEMENTE_SENHA!); await page.getByRole("button", { name: "Continuar" }).click(); const chave = await janela(page).locator("code").innerText(); await page.getByLabel("Código do aplicativo").fill(codigo(chave)); await page.getByRole("button", { name: "Ligar verificação" }).click(); await expect(page.getByText("Verificação em duas etapas ligada")).toBeVisible();
    await o.goto("/arquivos"); await o.waitForURL(/\/(verificar|entrar)/); await outro.close();
  });
  test("F08-E26 pedido atrasado, da sessão antiga, não derruba a nova", async ({ page, s, playwright }) => {
    const antes = s.cookies.map((c) => `${c.name}=${c.value}`).join("; "); await abrir(page, s, "/configuracoes"); await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByLabel("Senha atual").fill(process.env.SEMENTE_SENHA!); await page.getByLabel("Senha nova").fill("Nova-senha-de-teste-7"); await page.getByRole("button", { name: "Trocar senha" }).click(); await expect(page.getByText("Senha trocada")).toBeVisible();
    const r = await playwright.request.newContext({ extraHTTPHeaders: { cookie: antes } });
    for (const rota of [`/api/foto/${s.eu}`, "/projetos", "/"]) { const x = await r.get(`http://localhost:3310${rota}`, { maxRedirects: 0 }); expect(x.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value.slice(0, 60)), rota).toEqual([]); }
    await r.dispose();
  });
  test("F08-N4 abrir convites demais avisa, sem página de erro", async ({ page }) => {
    // Um endereço de internet só deste caso, para não gastar o limite dos outros.
    const headers = { "x-forwarded-for": `teste-${randomUUID()}` }, rota = `/convite/${randomUUID()}`; await page.setExtraHTTPHeaders(headers);
    await page.goto(rota, { waitUntil: "networkidle" }); await expect(page.getByText("Este convite não vale mais")).toBeVisible();
    for (let i = 0; i < 31; i++) await page.request.get(rota, { headers });
    await page.goto(rota, { waitUntil: "networkidle" }); await expect(page.getByText("Muitas tentativas seguidas")).toBeVisible(); await semFalhaDeAcesso(page);
  });
  test("F08-N3 muitos códigos errados travam por um tempo", async ({ page }) => {
    test.setTimeout(90_000); const d = await comDuasEtapas(); await page.context().addCookies(d.cookies); await page.goto("/verificar", { waitUntil: "networkidle" });
    for (const ruim of ["abc", "12345"]) { await page.getByLabel("Código").fill(ruim); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await expect(page.getByText("O código tem 6 números.")).toBeVisible(); }
    for (let i = 0; i < 7; i++) { await page.getByLabel("Código").fill(`00000${i}`); const r = page.waitForResponse((x) => x.request().method() === "POST"); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await r; await page.waitForTimeout(300); }
    await expect(page.getByText(/tentativas|Espere/)).toBeVisible(); await page.getByLabel("Código").fill(codigo(d.chave)); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForTimeout(1500); expect(page.url()).toContain("/verificar");
  });
});
