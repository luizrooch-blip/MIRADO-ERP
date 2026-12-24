import type { Proporcao } from "@/lib/data/tipos";

const medidas: Record<Proporcao, [number, number]> = { "1:1": [240, 240], "4:3": [320, 240], "16:9": [400, 225], "9:16": [225, 400] };
export const razao: Record<Proporcao, string> = { "1:1": "1 / 1", "4:3": "4 / 3", "16:9": "16 / 9", "9:16": "9 / 16" };

export const semente = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
function sorteio(a: number) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Desenho em relevo, sempre igual para a mesma semente. Faz as capas e as imagens de exemplo. */
export function Estampa({ semente: s, proporcao = "4:3", rotulo, className }: { semente: number; proporcao?: Proporcao; rotulo?: string; className?: string }) {
  const [w, h] = medidas[proporcao], r = sorteio(s);
  const lado = 18 + Math.floor(r() * 3) * 8, meio = lado / 2;
  const tipo = Math.floor(r() * 3), escuro = r() < 0.2, fx = 0.4 + r() * 0.9, fy = 0.4 + r() * 0.9, cx = r() * w, cy = r() * h;
  const blocos: { x: number; y: number; z: number; tinta: boolean }[] = [];
  for (let l = -1; l * meio < h + 80; l++) for (let c = -1; c * lado * 2 < w + lado * 2; c++) {
    const x = c * lado * 2 + (l % 2 ? lado : 0), y = l * meio;
    const onda = tipo === 0 ? (Math.sin((x / lado) * fx) + Math.cos((y / lado) * fy)) / 4 + 0.5 : tipo === 1 ? Math.max(0, 1 - Math.hypot(x - cx, y - cy) / (w * 0.8)) * 0.8 + r() * 0.2 : r() ** 2;
    blocos.push({ x, y, z: 4 + Math.round(onda * lado * 1.6), tinta: r() < 0.03 });
  }
  const p = (...v: number[]) => v.map((n) => n.toFixed(1)).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" role={rotulo ? "img" : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true} className={className}>
      <rect width={w} height={h} fill="var(--c-relief-right)" />
      {blocos.map(({ x, y, z, tinta }, i) => {
        const t = y - z, preto = tinta || escuro;
        return (
          <g key={i}>
            <path d={`M${p(x - lado, t)}L${p(x, t + meio)}V${(y + meio + 60).toFixed(1)}L${p(x - lado, y + 60)}Z`} fill={preto ? "color-mix(in srgb, var(--c-accent) 82%, var(--c-bg))" : "var(--c-relief-left)"} />
            <path d={`M${p(x + lado, t)}L${p(x, t + meio)}V${(y + meio + 60).toFixed(1)}L${p(x + lado, y + 60)}Z`} fill={preto ? "color-mix(in srgb, var(--c-accent) 66%, var(--c-bg))" : "var(--c-relief-right)"} />
            <path d={`M${p(x, t - meio)}L${p(x + lado, t)}L${p(x, t + meio)}L${p(x - lado, t)}Z`} fill={preto ? (tinta && escuro ? "var(--c-relief-top)" : "var(--c-accent)") : "var(--c-relief-top)"} stroke="var(--c-relief-left)" strokeWidth="0.5" />
          </g>
        );
      })}
    </svg>
  );
}
