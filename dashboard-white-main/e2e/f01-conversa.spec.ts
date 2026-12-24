import { abrir, contar, db, expect, REDE, saldo, semInternet, test } from "./base.ts";

const caixa = (p: import("@playwright/test").Page) => p.getByRole("textbox", { name: "Mensagem" });
const msgs = (p: import("@playwright/test").Page) => p.getByRole("list", { name: "Mensagens" }).locator("li");
const naConversa = /conversas\/[0-9a-f-]{36}$/;
async function nova(page: import("@playwright/test").Page, t: string) { await caixa(page).fill(t); await caixa(page).press("Enter"); await page.waitForURL(naConversa); await expect(page.getByRole("button", { name: "Refazer resposta" })).toBeVisible({ timeout: 15_000 }); return page.url().split("/").pop()!; }

test.describe("F01 conversar", () => {
  test("F01-H1 pergunta, resposta, cobrança e recarregar", async ({ page, s }) => {
    const antes = await saldo(s.ws); await abrir(page, s, "/conversas"); await nova(page, "Sugira nomes para um café");
    await expect(msgs(page)).toHaveCount(2); await page.reload(); await expect(msgs(page)).toHaveCount(2); expect(antes - (await saldo(s.ws))).toBe(10);
  });
  test("F01-E1 vazia ou só espaços não envia", async ({ page, s }) => {
    const n = await contar("conversations", s.ws); await abrir(page, s, "/conversas"); await caixa(page).fill("   \n "); await caixa(page).press("Enter"); await expect(page.getByRole("button", { name: "Enviar mensagem" })).toBeDisabled(); expect(await contar("conversations", s.ws)).toBe(n);
  });
  test("F01-E2 emoji no corte do título não quebra", async ({ page, s }) => {
    await abrir(page, s, "/conversas"); const t = "a".repeat(46) + "👩‍🚀" + " ação é ótima".repeat(20); const id = await nova(page, t);
    const { data } = await db.from("conversations").select("title").eq("id", id).single(); expect(data.title).not.toMatch(/�|[\ud800-\udbff](?![\udc00-\udfff])/); await expect(page.getByText(t, { exact: false }).first()).toBeVisible();
  });
  test("F01-E3 texto no limite de 8.000", async ({ page, s }) => { await abrir(page, s, "/conversas"); const id = await nova(page, "ção ".repeat(1999)); const { data } = await db.from("messages").select("body").eq("conversation_id", id).eq("author", "pessoa").single(); expect(data.body.length).toBeGreaterThan(7900); });
  test("F01-E4 clique duplo cria uma conversa só", async ({ page, s }) => {
    const n = await contar("conversations", s.ws); await abrir(page, s, "/conversas"); await caixa(page).fill("duas vezes"); await page.getByRole("button", { name: "Enviar mensagem" }).dblclick(); await page.waitForURL(naConversa); await page.waitForTimeout(2500); expect(await contar("conversations", s.ws)).toBe(n + 1);
  });
  test("F01-E5 sem internet, conversa nova não perde o texto", async ({ page, s, aceitos }) => {
    aceitos.push(REDE); await abrir(page, s, "/conversas"); await semInternet(page); await caixa(page).fill("texto precioso"); await caixa(page).press("Enter"); await expect(page.getByText("Sem conexão")).toBeVisible(); await expect(caixa(page)).toHaveValue("texto precioso");
  });
  test("F01-E6 sem internet, tentar de novo mantém a IA escolhida", async ({ page, s, aceitos }) => {
    aceitos.push(REDE); await abrir(page, s, `/conversas/${s.ids.c1}`); const antes = await saldo(s.ws), volta = await semInternet(page);
    await page.getByLabel("Qual IA usar").selectOption("detalhado"); await caixa(page).fill("pergunta sem rede"); await caixa(page).press("Enter"); await expect(page.getByText("Sem conexão")).toBeVisible(); await volta();
    await page.getByRole("button", { name: "Tentar de novo" }).click(); await expect(page.getByText("No modo Detalhado")).toBeVisible({ timeout: 15_000 }); expect(antes - (await saldo(s.ws))).toBe(25);
  });
  test("F01-E7 recarregar no meio não duplica nem cobra a mais", async ({ page, s }) => {
    const antes = await saldo(s.ws); await abrir(page, s, "/conversas"); await caixa(page).fill("Explique com calma"); await caixa(page).press("Enter"); await page.waitForURL(naConversa); await expect(page.getByText("Aqui a IA")).toBeVisible(); await page.reload(); await page.waitForTimeout(4000);
    const id = page.url().split("/").pop(), { data } = await db.from("messages").select("author,status").eq("conversation_id", id); const ia = data.filter((m: { author: string }) => m.author === "ia"); expect(ia.length).toBeLessThanOrEqual(1); expect(antes - (await saldo(s.ws))).toBe(10 * ia.length);
  });
  test("F01-E8 relógio do computador errado ainda recebe resposta", async ({ page, s }) => { await page.clock.install({ time: Date.now() + 3_600_000 }); await page.clock.resume(); await abrir(page, s, "/conversas"); await nova(page, "Sugira nomes"); await expect(msgs(page)).toHaveCount(2); });
  test("F01-E9 sessão vencida não perde a mensagem", async ({ page, s, aceitos }) => {
    aceitos.push(/401/); await abrir(page, s, "/conversas"); await caixa(page).fill("texto precioso"); await page.context().clearCookies(); await caixa(page).press("Enter"); await expect(page.getByText(/sessão acabou/i).first()).toBeVisible(); await expect(caixa(page)).toHaveValue("texto precioso");
  });
  test("F01-E10 refazer e parar na hora não apaga a resposta antiga", async ({ page, s }) => {
    await abrir(page, s, "/conversas"); const id = await nova(page, "Sugira nomes"); const antiga = (await db.from("messages").select("body").eq("conversation_id", id).eq("author", "ia").single()).data.body;
    await page.getByRole("button", { name: "Refazer resposta" }).click(); await page.getByRole("button", { name: "Parar resposta" }).click(); await page.waitForTimeout(2500); const { data } = await db.from("messages").select("body").eq("conversation_id", id).eq("author", "ia"); expect(data.map((m: { body: string }) => m.body)).toEqual([antiga]); await expect(msgs(page)).toHaveCount(2);
  });
  test("F01-E11 conversa com mais de mil mensagens mostra as novas", async ({ page, s }) => {
    const t0 = Date.now() - 5e6; const r = await db.from("messages").insert(Array.from({ length: 1010 }, (_, i) => ({ workspace_id: s.ws, conversation_id: s.ids.c1, created_by: i % 2 ? null : s.eu, author: i % 2 ? "ia" : "pessoa", body: `linha ${i}`, created_at: new Date(t0 + i * 1000).toISOString() }))); expect(r.error).toBeNull();
    await abrir(page, s, `/conversas/${s.ids.c1}`); await expect(page.getByText("linha 1009", { exact: true })).toBeVisible();
  });
  test("F01-E12 sair no meio e voltar mostra a resposta", async ({ page, s }) => {
    await abrir(page, s, "/conversas"); await caixa(page).fill("Explique com calma"); await caixa(page).press("Enter"); await page.waitForURL(naConversa); await expect(page.getByText("Aqui a IA")).toBeVisible(); await page.getByRole("link", { name: "Projetos" }).first().click(); await page.waitForURL("**/projetos"); await page.goBack(); await expect(page.getByText("cadastrou em Conhecimento")).toBeVisible({ timeout: 12_000 }); await expect(msgs(page)).toHaveCount(2); await expect(page.getByText("Sem resposta")).toHaveCount(0);
  });
  test("F01-E13 duas abas na mesma conversa", async ({ page, s, context }) => {
    await abrir(page, s, `/conversas/${s.ids.c8}`); const n = await contar("messages", s.ws, { conversation_id: s.ids.c8 }); const q = await context.newPage(); await q.goto(`/conversas/${s.ids.c8}`, { waitUntil: "networkidle" });
    await caixa(page).fill("da aba um"); await caixa(page).press("Enter"); await page.waitForTimeout(3500); await caixa(q).fill("da aba dois"); await caixa(q).press("Enter"); await q.waitForTimeout(3500); await page.reload(); expect(await contar("messages", s.ws, { conversation_id: s.ids.c8 })).toBe(n + 4); await expect(page.getByText("da aba um").first()).toBeVisible(); await expect(page.getByText("da aba dois").first()).toBeVisible();
  });
  test("F01-E14 caractere invisível colado não derruba", async ({ page, s }) => { await abrir(page, s, "/conversas"); await caixa(page).evaluate((e: HTMLTextAreaElement) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(e, "oi\u0000 tudo\u0007 bem"); e.dispatchEvent(new Event("input", { bubbles: true })); }); await caixa(page).press("Enter"); await page.waitForURL(naConversa); });
  test("F01-E15 clicar numa sugestão não apaga o que já foi escrito", async ({ page, s }) => { await abrir(page, s, "/conversas"); await caixa(page).fill("meu texto longo"); await page.getByRole("button", { name: "Sugira cinco nomes" }).click(); await expect(caixa(page)).toHaveValue(/meu texto longo/); });
  test("F01-N1 sem créditos avisa e não cobra", async ({ page, s, aceitos }) => { aceitos.push(/402/); await db.from("workspaces").update({ plan_credits: 3, extra_credits: 0 }).eq("id", s.ws); await abrir(page, s, "/conversas"); await caixa(page).fill("oi"); await caixa(page).press("Enter"); await expect(page.getByRole("link", { name: "Ir para Cobrança" })).toBeVisible(); expect(await saldo(s.ws)).toBe(3); });
  test("F01-N2 conversa apagada em outra aba", async ({ page, s, aceitos }) => { aceitos.push(/40[24]/); await abrir(page, s, `/conversas/${s.ids.c8}`); await db.from("conversations").delete().eq("id", s.ids.c8); await caixa(page).fill("oi"); await caixa(page).press("Enter"); await expect(page.getByText(/não existe mais/).first()).toBeVisible(); });
});
