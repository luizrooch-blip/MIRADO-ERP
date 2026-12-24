/** Só caminhos deste app: um link de fora nunca leva a pessoa para outro site. */
export function caminhoSeguro(v: unknown, site: string, padrao = "/") {
  if (typeof v !== "string" || !v) return padrao;
  try { const base = new URL(site), u = new URL(v, base); return u.origin === base.origin ? u.pathname + u.search : padrao; } catch { return padrao; }
}
