import { abrir, codigo, contar, db, expect, pessoa, R, saldo, semFalhaDeAcesso, test } from "./base";

const janela = (p: import("@playwright/test").Page) => p.getByRole("dialog");
/** Um PDF de uma página, com ou sem texto. */
function pdf(texto: string) {
  const corpo = texto ? `BT /F1 18 Tf 40 100 Td (${texto}) Tj ET` : "0 0 m 10 10 l S";
  const o = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${corpo.length}>>\nstream\n${corpo}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let s = "%PDF-1.4\n"; const p = o.map((x, i) => { const em = s.length; s += `${i + 1} 0 obj\n${x}\nendobj\n`; return em; });
  const x = s.length;
  return Buffer.from(`${s}xref\n0 6\n0000000000 65535 f \n${p.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
}

test.describe("Organização", () => {
  test("F08-H1 arquivar e desarquivar um projeto", async ({ page, s }) => {
    await abrir(page, s, `/projetos/${s.ids.aurora}`);
    await page.getByRole("tab", { name: "Configurações" }).click(); await page.getByRole("button", { name: "Arquivar projeto" }).click(); await expect(page.getByText("Projeto arquivado")).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: "Nova conversa" })).toHaveCount(0);
    await abrir(page, s, "/projetos"); await expect(page.getByRole("link", { name: /Padaria Aurora/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Arquivados" }).click(); await page.getByRole("link", { name: /Padaria Aurora/ }).click(); await page.waitForURL(/projetos\//);
    await page.getByRole("button", { name: "Desarquivar" }).first().click(); await expect(page.getByText("Projeto desarquivado")).toBeVisible();
    expect((await db.from("projects").select("archived_at").eq("id", s.ids.aurora).single()).data.archived_at).toBeNull();
  });
  test("F08-E1 projeto arquivado não aparece para escolher, mas o arquivo dele mantém o nome", async ({ page, s }) => {
    await db.from("projects").update({ archived_at: new Date().toISOString() }).eq("id", s.ids.aurora);
    await abrir(page, s, "/conhecimento"); await page.getByRole("button", { name: "Adicionar fonte" }).click(); await expect(janela(page).getByRole("option", { name: "Padaria Aurora" })).toHaveCount(0);
    await abrir(page, s, "/arquivos"); await expect(page.getByRole("cell", { name: "Padaria Aurora" }).first()).toBeVisible();
    await abrir(page, s, `/conversas?projeto=${s.ids.aurora}`); await expect(page.getByRole("heading", { name: "O que vamos criar?" })).toBeVisible();
  });
  test("F08-H2 ver pessoas e convidar dentro do projeto", async ({ page, s }) => {
    await abrir(page, s, `/projetos/${s.ids.aurora}`); await page.getByRole("tab", { name: "Pessoas (4)" }).click(); await expect(page.getByText("Caio Prado")).toBeVisible();
    await page.getByRole("button", { name: "Convidar pessoa" }).click(); await page.getByLabel("E-mail").fill(`proj-${R}@teste.example`); await janela(page).getByRole("button", { name: "Convidar" }).click(); await expect(page.getByRole("tab", { name: "Pessoas (5)" })).toBeVisible();
  });
  test("F08-H3 ordenar e ver arquivos em grade", async ({ page, s }) => {
    await abrir(page, s, "/arquivos"); await page.getByLabel("Ordenar por").selectOption("tamanho"); await expect(page.getByRole("row").nth(1)).toContainText("entrevista-botanica.mp3");
    await page.getByRole("button", { name: "Ver em grade" }).click(); await expect(page.getByRole("table")).toHaveCount(0); await expect(page.getByRole("list", { name: "Arquivos" }).getByRole("listitem").first()).toContainText("entrevista-botanica.mp3"); await semFalhaDeAcesso(page);
    await page.getByLabel("Marcar entrevista-botanica.mp3").check(); await page.getByRole("button", { name: "Excluir" }).click(); await janela(page).getByRole("button", { name: "Excluir" }).click(); await expect(page.getByText("1 arquivo excluído")).toBeVisible();
  });
  test("F08-H4 ordenar e ver fontes em grade", async ({ page, s }) => {
    await abrir(page, s, "/conhecimento"); await page.getByLabel("Ordenar por").selectOption("nome"); await page.getByRole("button", { name: "Ver em grade" }).click(); await expect(page.locator("main li", { hasText: "quintal.example" })).toBeVisible(); await semFalhaDeAcesso(page);
    await page.getByRole("button", { name: "Excluir Blog do podcast" }).click(); await janela(page).getByRole("button", { name: "Excluir fonte" }).click(); await expect(page.getByText("Fonte excluída")).toBeVisible();
  });
  test("F08-H5 buscar e filtrar pessoas e modelos", async ({ page, s }) => {
    await abrir(page, s, "/equipe"); await page.getByLabel("Buscar pessoas").fill("caio"); await expect(page.getByRole("row")).toHaveCount(2); await page.getByLabel("Buscar pessoas").fill("zzz"); await page.getByRole("button", { name: "Limpar filtros" }).click(); await page.getByRole("button", { name: "Convites" }).click(); await expect(page.getByRole("row")).toHaveCount(2);
    await abrir(page, s, "/modelos"); await expect(page.locator("main").getByRole("heading", { level: 2 })).toHaveCount(12); await page.getByLabel("Filtrar por categoria").selectOption("Vendas"); await page.getByRole("button", { name: "Documentos" }).click(); await page.getByLabel("Buscar modelos").fill("proposta"); await expect(page.locator("main").getByRole("heading", { level: 2 })).not.toHaveCount(12); await expect(page.getByRole("heading", { name: "Proposta comercial" })).toBeVisible();
  });
  test("F08-H6 atalho de nova conversa e menu recolhido", async ({ page, s }) => {
    await abrir(page, s, "/projetos"); await page.keyboard.press("ControlOrMeta+j"); await page.waitForURL(/\/conversas$/);
    const menu = page.locator("aside", { has: page.getByRole("link", { name: "Dashboard White" }) }), largura = async () => (await menu.boundingBox())!.width, botao = page.getByRole("button", { name: "Recolher ou mostrar o menu" });
    await page.waitForLoadState("networkidle"); await botao.click(); await expect.poll(largura).toBe(70); await expect(menu.getByRole("link", { name: "Arquivos" })).toBeVisible(); await semFalhaDeAcesso(page);
    await page.reload({ waitUntil: "networkidle" }); expect(await largura()).toBe(70); await botao.click(); await expect.poll(largura).toBe(228);
  });
  test("F08-E2 o atalho não descarta um documento sem perguntar", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); await page.getByLabel("Texto do documento").fill("não perca isto");
    let perguntou = 0; page.on("dialog", (d) => { if (d.type() === "confirm") perguntou++; void d.dismiss(); }); await page.keyboard.press("ControlOrMeta+j"); await page.waitForTimeout(600); expect(perguntou).toBe(1); await expect(page.getByLabel("Texto do documento")).toHaveValue("não perca isto");
  });
});

test.describe("Documento", () => {
  test("F08-H7 traduzir para o idioma escolhido e desfazer", async ({ page, s }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); const area = page.getByLabel("Texto do documento"), antes = await area.inputValue(), creditos = await saldo(s.ws);
    await page.getByRole("button", { name: "Traduzir" }).click(); await page.getByRole("menuitem", { name: "Francês" }).click(); await expect(area).toHaveValue(/em francês/); expect(creditos - (await saldo(s.ws))).toBe(10);
    await page.getByRole("button", { name: "Desfazer" }).click(); await expect(area).toHaveValue(antes); await expect(page.getByText("Tudo salvo")).toBeVisible();
    await page.getByRole("button", { name: "Continuar" }).click(); await expect(area).toHaveValue(/continuaria/); await area.press("End"); await area.pressSequentially("x"); await expect(page.getByRole("button", { name: "Desfazer" })).toHaveCount(0);
  });
  test("F08-H8 ligar e desligar fontes do documento", async ({ page, s }) => {
    const q = { document_id: s.ids.d1 }; expect(await contar("document_sources", s.ws, q)).toBe(1);
    await abrir(page, s, `/documentos/${s.ids.d1}`); await page.getByRole("button", { name: "Fontes (1)" }).click(); await page.getByRole("switch", { name: "Tom de voz da padaria" }).click(); await expect.poll(() => contar("document_sources", s.ws, q)).toBe(2); await semFalhaDeAcesso(page);
    await page.getByRole("switch", { name: "Manual da marca Maré" }).click(); await expect.poll(() => contar("document_sources", s.ws, q)).toBe(1); await page.keyboard.press("Escape"); await expect(page.getByRole("button", { name: "Fontes (1)" })).toBeVisible();
  });
  test("F08-H9 link público abre sem login, mostra o salvo e para de valer", async ({ page, s, browser }) => {
    await abrir(page, s, `/documentos/${s.ids.d1}`); await page.getByLabel("Texto do documento").fill("rascunho secreto"); await page.getByRole("button", { name: "Compartilhar" }).click(); await page.getByRole("switch", { name: "Link público" }).click(); await expect(janela(page).getByText("Há alterações não salvas")).toBeVisible();
    const url = await page.getByLabel("Endereço").inputValue(), fora = await browser.newContext(), f = await fora.newPage();
    await f.goto(url, { waitUntil: "networkidle" }); await expect(f.getByRole("heading", { level: 1 })).toContainText("Proposta"); const t = await f.content(); for (const x of ["rascunho secreto", "Estúdio Jabuti", "Marina", s.email, s.ws]) expect(t).not.toContain(x); expect(t).toMatch(/noindex/); await semFalhaDeAcesso(f);
    await page.getByRole("switch", { name: "Link público" }).click(); await expect(page.getByText("Link desligado")).toBeVisible(); await f.reload(); await expect(f.getByText("Este link não vale mais")).toBeVisible();
    await page.getByRole("switch", { name: "Link público" }).click(); await expect(page.getByLabel("Endereço")).not.toHaveValue(url); await expect(page.getByLabel("Endereço")).toBeVisible(); await f.reload(); await expect(f.getByText("Este link não vale mais")).toBeVisible(); await fora.close();
  });
  test("F08-N1 quem só lê não compartilha nem liga fontes", async ({ page, s }) => {
    await db.from("memberships").update({ role: "admin" }).eq("workspace_id", s.ws).neq("user_id", s.eu); await db.from("memberships").update({ role: "leitor" }).eq("workspace_id", s.ws).eq("user_id", s.eu);
    await abrir(page, s, `/documentos/${s.ids.d1}`); await page.getByRole("button", { name: "Compartilhar" }).click(); await expect(page.getByRole("switch", { name: "Link público" })).toBeDisabled(); await page.keyboard.press("Escape"); await page.getByRole("button", { name: /^Fontes/ }).click(); await expect(page.getByRole("switch", { name: "Manual da marca Maré" })).toBeDisabled();
  });
});

test.describe("Conversa, uso e perfil", () => {
  test("F08-H10 sugestão preenche a caixa sem gastar", async ({ page, s }) => {
    await abrir(page, s, `/conversas/${s.ids.c1}`); const antes = await saldo(s.ws); await page.getByRole("button", { name: "Transforme em uma lista" }).click(); await expect(page.getByLabel("Mensagem", { exact: true })).toHaveValue("Transforme em uma lista"); await expect(page.getByLabel("Mensagem", { exact: true })).toBeFocused(); await expect(page.getByRole("list", { name: "Sugestões para continuar" })).toHaveCount(0); expect(await saldo(s.ws)).toBe(antes);
  });
  test("F08-H11 uso por projeto", async ({ page, s }) => { await abrir(page, s, "/uso"); const b = page.locator("section", { has: page.getByRole("heading", { name: "Créditos por projeto" }) }); await expect(b.getByRole("listitem")).not.toHaveCount(0); await expect(b).toContainText("Sem projeto"); });
  test("F08-H12 PDF vira fonte; PDF sem texto avisa", async ({ page, s }) => {
    await abrir(page, s, "/arquivos"); for (const [n, t] of [["lido.pdf", "Horario da padaria"], ["foto.pdf", ""]]) { await page.locator("main input[type=file]").setInputFiles({ name: n, mimeType: "application/pdf", buffer: pdf(t) }); await expect(page.getByText(n)).toBeVisible(); }
    await abrir(page, s, "/conhecimento"); await page.getByRole("button", { name: "Adicionar fonte" }).click(); await janela(page).getByRole("button", { name: "Arquivo" }).click(); await page.getByLabel("Nome", { exact: true }).fill("Horários"); await page.getByLabel("Arquivo", { exact: true }).selectOption({ label: "foto.pdf" }); await janela(page).getByRole("button", { name: "Adicionar fonte" }).click(); await expect(page.getByText(/não tem texto/)).toBeVisible();
    await page.getByLabel("Arquivo", { exact: true }).selectOption({ label: "lido.pdf" }); await janela(page).getByRole("button", { name: "Adicionar fonte" }).click(); await expect(page.getByText("Fonte adicionada")).toBeVisible();
    expect((await db.from("sources").select("content").eq("workspace_id", s.ws).eq("name", "Horários").single()).data.content).toContain("Horario da padaria");
  });
  test("F08-H13 foto e idioma no perfil", async ({ page, s }) => {
    await abrir(page, s, "/configuracoes"); const png = await page.screenshot({ clip: { x: 0, y: 0, width: 300, height: 200 } });
    await page.locator("main input[type=file]").setInputFiles({ name: "eu.png", mimeType: "image/png", buffer: png }); await expect(page.getByText("Foto salva")).toBeVisible(); const foto = page.locator("main img[alt='Marina Duarte']"); await expect(foto).toBeVisible(); expect(await foto.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(256);
    await page.locator("main input[type=file]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("nada") }); await expect(page.getByText(/Não deu para abrir/)).toBeVisible();
    await page.getByLabel("Idioma das respostas da IA").selectOption("es"); await page.getByRole("button", { name: "Salvar alterações" }).click(); await expect(page.getByText("Alterações salvas")).toBeVisible(); expect((await db.from("profiles").select("language").eq("id", s.eu).single()).data.language).toBe("es");
    await page.getByRole("button", { name: "Tirar foto" }).click(); await expect(page.getByText("Foto removida")).toBeVisible(); expect((await db.storage.from("fotos").list(s.eu)).data).toEqual([]);
  });
  test("F08-H14 verificação em duas etapas: ligar, entrar com código e desligar", async ({ page }) => {
    test.setTimeout(120_000);
    const email = `duas-${R}-${Math.random().toString(36).slice(2, 7)}@teste.example`, eu = await pessoa("Duas Etapas", email), senha = process.env.SEMENTE_SENHA!;
    await db.from("memberships").insert({ workspace_id: (await db.from("workspaces").insert({ name: "Cofre" }).select("id").single()).data.id, user_id: eu, role: "admin" });
    const logar = async () => { await page.goto("/entrar", { waitUntil: "networkidle" }); await page.getByLabel("E-mail").fill(email); await page.getByLabel("Senha").fill(senha); await page.getByRole("button", { name: "Entrar" }).click(); };
    await logar(); await page.waitForURL("http://localhost:3310/"); await page.goto("/configuracoes", { waitUntil: "networkidle" }); await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByRole("button", { name: "Ligar", exact: true }).click();
    await page.getByLabel("Sua senha").fill("errada-errada"); await page.getByRole("button", { name: "Continuar" }).click(); await expect(page.getByText("A senha atual não confere.")).toBeVisible();
    await page.getByLabel("Sua senha").fill(senha); await page.getByRole("button", { name: "Continuar" }).click(); await expect(page.getByAltText("Código QR para o aplicativo")).toBeVisible(); await semFalhaDeAcesso(page);
    const chave = await janela(page).locator("code").innerText(), campo = page.getByLabel("Código do aplicativo");
    await campo.fill("000000"); await page.getByRole("button", { name: "Ligar verificação" }).click(); await expect(page.getByText("O código não confere.", { exact: false }).first()).toBeVisible();
    await campo.fill(codigo(chave)); await page.getByRole("button", { name: "Ligar verificação" }).click(); await expect(page.getByText("Verificação em duas etapas ligada")).toBeVisible();
    // Só a senha não basta mais, em nenhuma tela.
    await page.context().clearCookies(); await logar(); await page.waitForURL(/\/verificar/); await semFalhaDeAcesso(page); await page.goto("/arquivos"); await page.waitForURL(/\/verificar\?voltar=%2Farquivos/); expect((await page.request.get("/api/foto/" + eu, { maxRedirects: 0 })).status()).not.toBe(200);
    await page.getByLabel("Código").fill("000000"); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await expect(page.getByText("O código não confere.", { exact: false })).toBeVisible();
    await page.getByLabel("Código").fill(codigo(chave)); await page.getByRole("button", { name: "Entrar", exact: true }).click(); await page.waitForURL(/\/arquivos$/);
    // Desligar pede a senha e o código; errar não derruba a sessão.
    await page.goto("/configuracoes", { waitUntil: "networkidle" }); await page.getByRole("tab", { name: "Segurança" }).click(); await page.getByRole("button", { name: "Desligar", exact: true }).click(); await page.getByLabel("Sua senha").fill(senha); await janela(page).getByLabel("Código do aplicativo").fill("000000"); await page.getByRole("button", { name: "Desligar verificação" }).click(); await expect(page.getByText("O código não confere.", { exact: false }).first()).toBeVisible();
    await janela(page).getByLabel("Código do aplicativo").fill(codigo(chave)); await page.getByRole("button", { name: "Desligar verificação" }).click(); await expect(page.getByText("Verificação desligada")).toBeVisible();
    await page.context().clearCookies(); await logar(); await page.waitForURL("http://localhost:3310/");
  });
});

