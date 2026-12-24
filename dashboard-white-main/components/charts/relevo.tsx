"use client";
import { useState, type KeyboardEvent } from "react";
import { dias, diasCurtos, faixa, pico, type Semana } from "@/lib/semana";

const HX = 22, HY = 11, ALTURA = 116, TOPO = 96, GAP = 1.5;

/** A semana em relevo: cada coluna é uma faixa de 2 horas; a mais alta é preta. */
export function Relevo({ semana }: { semana: Semana }) {
  const alto = pico(semana);
  const [ativo, setAtivo] = useState({ dia: alto.dia, hora: alto.hora });
  const D = semana.length, H = semana[0].length;
  const ox = D * HX + 20;
  const largura = (D + H) * HX + 60, altura = TOPO + (D + H) * HY + 34;
  const P = (h: number, d: number, z = 0) => [ox + (h - d) * HX, TOPO + (h + d) * HY - z] as const;
  const poly = (...pts: (readonly [number, number])[]) => pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");

  const celulas = semana
    .flatMap((linha, dia) => linha.map((valor, hora) => ({ dia, hora, valor, z: 3 + (alto.valor ? (valor / alto.valor) * ALTURA : 0) })))
    .sort((a, b) => a.hora + a.dia - (b.hora + b.dia));

  function teclas(e: KeyboardEvent) {
    const passo = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[e.key];
    if (!passo) return;
    e.preventDefault();
    setAtivo(({ dia, hora }) => ({ dia: Math.min(D - 1, Math.max(0, dia + passo[0])), hora: Math.min(H - 1, Math.max(0, hora + passo[1])) }));
  }

  const valor = semana[ativo.dia][ativo.hora];
  const g = GAP / (HX * 2);
  return (
    <figure>
      <div role="group" tabIndex={0} aria-label="Atividade da semana por dia e horário. Use as setas para percorrer." onKeyDown={teclas} onPointerLeave={() => setAtivo({ dia: alto.dia, hora: alto.hora })} className="rounded-lg">
        <svg viewBox={`0 0 ${largura} ${altura}`} className="block h-auto w-full" aria-hidden>
          <g fill="var(--c-relief-shadow)" opacity="0.07">
            {celulas.map(({ dia, hora, z }) => {
              const s = z / 40;
              return <polygon key={`${dia}-${hora}`} points={poly(P(hora, dia), P(hora + 1 + s, dia), P(hora + 1 + s, dia + 1), P(hora, dia + 1))} />;
            })}
          </g>
          {celulas.map(({ dia, hora, z }) => {
            const a = hora + g, b = hora + 1 - g, c = dia + g, d = dia + 1 - g;
            const sel = dia === ativo.dia && hora === ativo.hora;
            const topo = dia === alto.dia && hora === alto.hora && alto.valor > 0;
            const tinta = topo || sel;
            return (
              <g key={`${dia}-${hora}`} className="animate-[rise_500ms_var(--ease-out)_backwards]" style={{ animationDelay: `${(hora + dia) * 22}ms` }} onPointerEnter={() => setAtivo({ dia, hora })}>
                <polygon points={poly(P(a, d, z), P(b, d, z), P(b, d), P(a, d))} fill={tinta ? "color-mix(in srgb, var(--c-accent) 82%, var(--c-bg))" : "var(--c-relief-left)"} />
                <polygon points={poly(P(b, c, z), P(b, d, z), P(b, d), P(b, c))} fill={tinta ? "color-mix(in srgb, var(--c-accent) 66%, var(--c-bg))" : "var(--c-relief-right)"} />
                <polygon points={poly(P(a, c, z), P(b, c, z), P(b, d, z), P(a, d, z))} fill={tinta ? "var(--c-accent)" : "var(--c-relief-top)"} />
              </g>
            );
          })}
          <g fill="var(--c-text-muted)" fontSize="11" fontWeight="500">
            {diasCurtos.map((n, d) => { const [x, y] = P(H, d + 0.5); return <text key={n} x={x + 8} y={y + 6}>{n}</text>; })}
            {Array.from({ length: H / 2 }, (_, i) => i * 2).map((h) => { const [x, y] = P(h + 0.5, D); return <text key={h} x={x - 6} y={y + 14} textAnchor="end">{h * 2}h</text>; })}
          </g>
        </svg>
      </div>
      <figcaption>
        <p aria-live="polite" className="text-text-muted">
          <strong className="font-semibold text-text">{valor} {valor === 1 ? "atividade" : "atividades"}</strong> {ativo.dia >= 5 ? "no" : "na"} {dias[ativo.dia]}, das {faixa(ativo.hora)}
        </p>
        <details className="mt-2">
          <summary className="w-fit font-semibold underline underline-offset-4">Ver em tabela</summary>
          <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Tabela de atividades">
            <table className="w-full text-right tabular-nums">
              <thead><tr><th scope="col" className="p-1 text-left font-medium text-text-muted">Dia</th>{semana[0].map((_, h) => <th key={h} scope="col" className="p-1 font-medium text-text-muted">{h * 2}h</th>)}</tr></thead>
              <tbody>{semana.map((l, d) => <tr key={d}><th scope="row" className="p-1 text-left font-medium">{diasCurtos[d]}</th>{l.map((v, h) => <td key={h} className="p-1">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      </figcaption>
    </figure>
  );
}
