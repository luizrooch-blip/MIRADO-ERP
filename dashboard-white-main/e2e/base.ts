import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { cena, cookiesDe, db, espaco, pessoa, R } from "../testes/gente.mjs";

export { cookiesDe, db, espaco, expect, pessoa, R };
export type Sessao = { email: string; eu: string; ws: string; ids: Record<string, string>; cookies: Parameters<ReturnType<Page["context"]>["addCookies"]>[0] };
const chave = (t: string) => t.replace(/[^a-z0-9]/gi, "").slice(0, 12) + Math.random().toString(36).slice(2, 8);

/** Cada teste tem sua própria pessoa, espaço e dados. Erro no console ou resposta 5xx reprova, a não ser que esteja em `aceitos`. */
export const test = base.extend<{ s: Sessao; vazio: boolean; aceitos: RegExp[]; vigia: void }>({
  vazio: [false, { option: true }],
  aceitos: async ({}, usar) => { await usar([]); },
  s: async ({ vazio }, usar, info) => { await usar(await cena(chave(info.title), vazio)); },
  vigia: [async ({ page, aceitos }, usar) => {
    // Um endereço de internet para cada caso: assim um não gasta o limite de tentativas do outro, nem o de quem usa o app neste Mac.
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `teste-${R}-${Math.random().toString(36).slice(2)}` });
    const erros: string[] = [];
    page.on("console", (m) => m.type() === "error" && erros.push(`console: ${m.text().slice(0, 400)}`));
    page.on("pageerror", (e) => erros.push(`página: ${String(e).slice(0, 400)}`));
    page.on("response", (r) => r.status() >= 500 && erros.push(`${r.status()} em ${r.url()}`));
    await usar();
    expect(erros.filter((e) => !aceitos.some((a) => a.test(e)))).toEqual([]);
  }, { auto: true }],
});
export async function entrar(page: Page, s: Sessao) { await page.context().addCookies(s.cookies); }
/** Abre uma tela já pronta para clicar. */
export async function abrir(page: Page, s: Sessao, rota: string) { await entrar(page, s); await page.goto(rota, { waitUntil: "networkidle" }); }
export const REDE = /Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch|fetch failed|net::ERR/;
export const saldo = async (ws: string): Promise<number> => { const { data } = await db.from("workspaces").select("plan_credits,extra_credits").eq("id", ws).single(); return data.plan_credits + data.extra_credits; };
export const contar = async (tabela: string, ws: string, campos: Record<string, unknown> = {}): Promise<number> => { const { count } = await db.from(tabela).select("id", { count: "exact", head: true }).eq("workspace_id", ws).match(campos); return count; };
/** Espera as animações que acabam: no meio delas, a cor medida não é a final. */
const parar = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))).then(() => {}));
export async function semFalhaDeAcesso(page: Page) { await expect(page.locator("button[aria-busy=true]")).toHaveCount(0); await parar(page); const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze(); expect(r.violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 150)}`)).toEqual([]); }
export const sobra = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/** Derruba só os pedidos que gravam, como se a internet caísse. */
export async function semInternet(page: Page) { await page.route("**/*", (r) => (r.request().method() === "POST" ? r.abort("internetdisconnected") : r.continue())); return () => page.unrouteAll(); }
export const LONGO = "Supercalifragilistico".repeat(4).slice(0, 80);
/** O mesmo cálculo do aplicativo de códigos (RFC 6238). */
export function codigo(chave: string, passo = Math.floor(Date.now() / 30_000)) {
  const bits = [...chave.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const k = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))), m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(passo));
  const h = createHmac("sha1", k).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** Uma pessoa com a segunda etapa já ligada, sozinha num espaço. Os cookies são só da senha. */
export async function comDuasEtapas() {
  const email = `duas-${R}-${Math.random().toString(36).slice(2, 7)}@teste.example`, senha = process.env.SEMENTE_SENHA!, eu: string = await pessoa("Duas Etapas", email), ws: string = await espaco("Cofre", [[eu, "admin"]]);
  const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await c.auth.signInWithPassword({ email, password: senha });
  const { data: f } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "teste" });
  if (!f) throw new Error("não cadastrou");
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: codigo(f.totp.secret) });
  if (error) throw error;
  return { email, senha, eu, ws, chave: f.totp.secret, cookies: (await cookiesDe(email)) as Sessao["cookies"] };
}
