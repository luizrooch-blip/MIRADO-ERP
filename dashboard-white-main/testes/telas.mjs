import { chromium } from "playwright-core";
import fs from "fs";
import { B, cena, faxina } from "./gente.mjs";
const { ids, cookies } = await cena("telas");
const exe = process.argv[2];
const rotas = { "S01": "/", "S02": "/conversas", "S03": "/conversas/" + ids.c1, "S04": "/imagens", "S05": "/projetos", "S06": "/projetos/" + ids.aurora, "S07": "/conhecimento", "S08": "/arquivos", "S09": "/documentos/" + ids.d1, "S11": "/prompts", "S12": "/modelos", "S13": "/equipe", "S14": "/cobranca", "S15": "/uso", "S16": "/ajuda", "S17": "/configuracoes", "S20": "/entrar", "S21": "/criar-conta", "S23": "/esqueci", "S24": "/privacidade" };
const axe = fs.readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const b = await chromium.launch({ executablePath: exe });
fs.mkdirSync(process.env.FOTOS ?? "/tmp/fotos", { recursive: true });
for (const [nome, vp, tema] of [["desk", { width: 1440, height: 900 }, "light"], ["cel", { width: 390, height: 844 }, "light"], ["esc", { width: 1440, height: 900 }, "dark"]]) {
  const ctx = await b.newContext({ viewport: vp, colorScheme: tema, reducedMotion: "reduce", locale: "pt-BR" }); await ctx.addInitScript((t) => localStorage.setItem("theme", t), tema);
  for (const [id, r] of Object.entries(rotas)) {
    if (["S20", "S21", "S23", "S24"].includes(id)) await ctx.clearCookies(); else await ctx.addCookies(cookies);
    const p = await ctx.newPage(); const erros = [];
    p.on("console", (m) => m.type() === "error" && erros.push(m.text().slice(0, 300))); p.on("pageerror", (e) => erros.push(String(e).slice(0, 300)));
    await p.goto(B + r, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
    const largo = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.evaluate(axe);
    const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })).violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target.join(" ") + " :: " + n.html.slice(0, 120)).join(" | ")}`));
    await p.screenshot({ path: `${process.env.FOTOS ?? "/tmp/fotos"}/${nome}-${id}.png`, fullPage: true });
    if (largo > 0 || erros.length || v.length) console.log(nome, id, largo > 0 ? `SOBRA ${largo}px` : "", erros, v);
    await p.close();
  }
  await ctx.close();
}
await faxina(); await b.close(); console.log("fim");
