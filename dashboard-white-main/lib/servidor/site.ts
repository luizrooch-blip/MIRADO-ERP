import "server-only";
import { lookup as dnsLookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, isIPv4, type LookupFunction } from "node:net";
import { Aviso } from "@/lib/aviso";
import { limpo } from "./erros";

// Endereços internos: ninguém pode usar este servidor como ponte para a rede de dentro.
const b = new BlockList();
([["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const).forEach(([ip, n]) => b.addSubnet(ip, n, "ipv4"));
// Em IPv6, só o que é público (2000::/3) e fora das faixas que embutem IPv4.
const v6ok = new BlockList(); v6ok.addSubnet("2000::", 3, "ipv6");
const v6nao = new BlockList(); ([["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const).forEach(([ip, n]) => v6nao.addSubnet(ip, n, "ipv6"));
export const ipPublico = (ip: string) => isIPv4(ip) ? !b.check(ip, "ipv4") : isIP(ip) === 6 && v6ok.check(ip, "ipv6") && !v6nao.check(ip, "ipv6");

const FORA = "Este site não pode ser lido. Confira o endereço.";
// A conferência acontece na hora de conectar: trocar o DNS no meio do caminho não engana.
const procurar: LookupFunction = (host, op, cb) => dnsLookup(host, { ...op, all: true }, (erro, lista) => {
  if (erro) return cb(erro, "", 4);
  if (!lista.length || lista.some((x) => !ipPublico(x.address))) return cb(new Aviso(FORA) as NodeJS.ErrnoException, "", 4);
  if (op.all) (cb as unknown as (e: null, l: typeof lista) => void)(null, lista); else cb(null, lista[0].address, lista[0].family);
});

function pedir(url: URL): Promise<{ status: number; destino?: string; tipo: string; corpo: string }> {
  return new Promise((ok, erro) => {
    const r = (url.protocol === "https:" ? https : http).get(url, { lookup: procurar, agent: false, timeout: 8000, headers: { "user-agent": "DashboardWhite/1.0", accept: "text/html,text/plain", "accept-encoding": "identity" } }, (res) => {
      const partes: Buffer[] = []; let n = 0;
      const status = res.statusCode ?? 0, fim = () => ok({ status, destino: res.headers.location, tipo: res.headers["content-type"] ?? "", corpo: Buffer.concat(partes).toString("utf8") });
      if (status >= 300 && status < 400) { res.resume(); fim(); return; }
      res.on("data", (p: Buffer) => { n += p.length; partes.push(p); if (n > 2_000_000) { res.destroy(); fim(); } });
      res.on("end", fim); res.on("error", erro);
    });
    const prazo = setTimeout(() => r.destroy(new Error("demorou")), 12_000);
    r.on("close", () => clearTimeout(prazo)); r.on("timeout", () => r.destroy(new Error("demorou"))); r.on("error", erro);
  });
}

const sinais: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const semHtml = (h: string) => h.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1\s*>/gi, "").replace(/<\/(p|div|li|h[1-6]|tr|section|article)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => { try { return String.fromCodePoint(parseInt(n, x ? 16 : 10)); } catch { return ""; } }).replace(/&(\w+);/g, (t, n) => sinais[n] ?? t).replace(/[ \t\r]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Lê o texto de uma página pública. */
export async function lerSite(endereco: string, max = 20_000) {
  let url: URL;
  try { url = new URL(endereco); } catch { throw new Aviso("Use um endereço completo, como https://site.com.br."); }
  for (let i = 0; i < 4; i++) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port)) || (isIP(host) && !ipPublico(host))) throw new Aviso(FORA);
    let r: Awaited<ReturnType<typeof pedir>>;
    try { r = await pedir(url); } catch { throw new Aviso(FORA); }
    if (r.status >= 300 && r.status < 400 && r.destino) { try { url = new URL(r.destino, url); } catch { throw new Aviso(FORA); } continue; }
    if (r.status !== 200 || !/^text\/(html|plain)/.test(r.tipo)) throw new Aviso(FORA);
    const t = limpo((r.tipo.startsWith("text/html") ? semHtml(r.corpo) : r.corpo).slice(0, max));
    if (!t) throw new Aviso("Este site não tem texto que dê para ler.");
    return t;
  }
  throw new Aviso(FORA);
}
