import { clsx } from "clsx";
import { numero } from "@/lib/formato";
import { marcas } from "@/lib/marcas";

/** Do preto ao cinza claro, na ordem dos itens. Serve nos dois modos. */
export const tom = (i: number) => `color-mix(in srgb, var(--c-chart) ${[100, 66, 44, 28][Math.min(i, 3)]}%, var(--c-sunken))`;

/** Curva suave por pontos igualmente espaçados, numa tela de 100 por 100. */
function curva(v: number[], max: number, meio = 0) {
  const x = (i: number) => (v.length === 1 ? 50 : meio + (i / (v.length - 1)) * (100 - 2 * meio)), y = (n: number) => 100 - (n / max) * 100;
  const d = v.map((n, i) => { if (!i) return `M${x(0)} ${y(n)}`; const c = (x(i - 1) + x(i)) / 2; return `C${c} ${y(v[i - 1])} ${c} ${y(n)} ${x(i)} ${y(n)}`; }).join("");
  return { d, x, y };
}

const dica = "pointer-events-none absolute z-10 -translate-y-2 rounded-md bg-surface px-3 py-2 text-left text-xs whitespace-nowrap text-text opacity-0 shadow-pop transition group-hover:opacity-100 group-focus-visible:opacity-100";

/** As atividades da semana e as da anterior, em curva. */
export function Ritmo({ dias, atual, antes }: { dias: readonly string[]; atual: number[]; antes: number[] }) {
  const max = Math.max(1, ...atual, ...antes) * 1.08, a = curva(atual, max), b = curva(antes, max);
  return (
    <figure className="mx-auto w-full max-w-[27rem]">
      <figcaption className="sr-only">Atividades por dia: últimos 7 dias e semana anterior</figcaption>
      <div className="relative mx-2 h-28">
        {[0, 50, 100].map((y) => <i key={y} aria-hidden className="absolute inset-x-0 border-t border-dashed border-text/20" style={{ top: `${y}%` }} />)}
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="revela absolute inset-0 size-full overflow-visible" fill="none">
          <path d={b.d} stroke="var(--c-chart-quiet)" strokeOpacity=".75" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <path d={a.d} stroke="var(--c-chart)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {atual.map((v, i) => <i key={i} aria-hidden className={clsx("surge absolute -translate-1/2 rounded-pill border-2 border-chart bg-surface", i === atual.length - 1 ? "size-3" : "size-2")} style={{ left: `${a.x(i)}%`, top: `${a.y(v)}%` }} />)}
        <ul className="absolute inset-0">
          {dias.map((d, i) => (
            <li key={d} className="absolute -inset-y-2" style={{ left: `${a.x(i)}%`, width: `${100 / 7}%`, transform: "translateX(-50%)" }}>
              <div tabIndex={0} role="img" aria-label={`${d}: ${numero(atual[i])} nos últimos 7 dias, ${numero(antes[i])} na semana anterior`} className="group relative size-full rounded-sm">
                <span aria-hidden className={clsx(dica, "bottom-full", i === 0 ? "left-0 translate-x-0" : i === dias.length - 1 ? "right-0 left-auto translate-x-0" : "left-1/2 -translate-x-1/2")}><b className="font-semibold">{numero(atual[i])}</b> {d.toLowerCase()}<span className="block text-text-muted">{numero(antes[i])} na anterior</span></span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div aria-hidden className="relative mx-2 mt-4 h-4 text-2xs text-text-muted">{dias.map((d, i) => <span key={d} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${a.x(i)}%` }}>{d}</span>)}</div>
    </figure>
  );
}

/** Colunas com uma linha por cima, para o cartão preto. */
export function Semanas({ itens, unidade }: { itens: { nome: string; valor: number }[]; unidade: string }) {
  const eixo = marcas(Math.max(1, ...itens.map((i) => i.valor))), max = eixo.at(-1)!, n = itens.length, c = curva(itens.map((i) => i.valor), max, 50 / n);
  return (
    <figure className="mt-auto flex gap-3 pt-6 text-xs">
      <figcaption className="sr-only">{unidade} por semana</figcaption>
      <div aria-hidden className="relative h-32 w-8 shrink-0 text-right text-on-inverse-muted tabular-nums">{eixo.map((v) => <span key={v} className="absolute right-0 translate-y-1/2 whitespace-nowrap" style={{ bottom: `${(v / max) * 100}%` }}>{numero(v)}</span>)}</div>
      <div className="min-w-0 flex-1">
        <div className="relative h-32">
          {eixo.map((v) => <i key={v} aria-hidden className="absolute inset-x-0 border-t border-dashed border-on-inverse/20" style={{ bottom: `${(v / max) * 100}%` }} />)}
          <ul className="absolute inset-0 flex">{itens.map((i) => (
            <li key={i.nome} className="relative flex-1" title={`${i.nome}: ${numero(i.valor)} ${unidade.toLowerCase()}`}>
              <span className="sr-only">{i.nome}: {numero(i.valor)}</span>
              <span aria-hidden className="cresce-y absolute inset-x-[15%] bottom-0 rounded-t-[8px] border border-b-0 border-on-inverse/30 bg-linear-to-b from-on-inverse/45 to-on-inverse/10" style={{ height: `${(i.valor / max) * 100}%` }} />
            </li>
          ))}</ul>
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="revela absolute inset-0 size-full overflow-visible" fill="none"><path d={c.d} stroke="var(--c-on-inverse)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg>
          {itens.map((i, k) => (
            <span key={i.nome} aria-hidden className="absolute" style={{ left: `${c.x(k)}%`, top: `${c.y(i.valor)}%` }}>
              <i className="surge absolute -translate-1/2 size-2.5 rounded-pill border-2 border-inverse bg-on-inverse" />
              <span className="absolute -translate-x-1/2 -translate-y-[calc(100%+8px)]"><b className="surge block whitespace-nowrap rounded-pill border border-on-inverse/15 bg-inverse px-2 py-0.5 text-2xs font-semibold tabular-nums">{numero(i.valor)}</b></span>
            </span>
          ))}
        </div>
        <div aria-hidden className="mt-2 flex text-center text-on-inverse-muted">{itens.map((i) => <span key={i.nome} className="min-w-0 flex-1 truncate">{i.nome}</span>)}</div>
      </div>
    </figure>
  );
}

/** Rosca com o total no meio e a lista ao lado. */
export function Rosca({ itens, unidade }: { itens: { label: string; value: number }[]; unidade: string }) {
  const total = itens.reduce((s, i) => s + i.value, 0) || 1;
  const fatias = itens.map((i, k) => ({ ...i, parte: (i.value / total) * 100, inicio: (itens.slice(0, k).reduce((s, x) => s + x.value, 0) / total) * 100, cor: tom(k) }));
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
      <div className="relative size-24 shrink-0">
        <svg aria-hidden viewBox="0 0 96 96" className="size-full -rotate-90"><circle cx="48" cy="48" r="34" fill="var(--c-surface)" />{fatias.map((f) => <circle key={f.label} cx="48" cy="48" r="40" fill="none" strokeWidth="14" pathLength="100" className="risca" style={{ stroke: f.cor, strokeDasharray: `${f.parte} 100`, strokeDashoffset: -f.inicio }} />)}</svg>
        <p className="absolute inset-0 grid place-content-center text-center"><strong className="text-sm leading-4 font-semibold tabular-nums">{numero(total)}</strong><span className="text-2xs text-text-muted">{unidade}</span></p>
      </div>
      <ul className="grid min-w-32 flex-1 grid-cols-1 gap-2">{fatias.map((f) => <li key={f.label} className="flex items-center gap-2.5 text-xs"><i aria-hidden className="size-2 shrink-0 rounded-pill" style={{ background: f.cor }} /><span className="min-w-0 truncate">{f.label}</span><span className="ml-auto tabular-nums">{numero(f.value)}</span></li>)}</ul>
    </div>
  );
}

/** Faixa dividida em partes, com a lista embaixo. */
export function Faixa({ itens, alta }: { alta?: boolean; itens: { label: string; value: number; texto: string }[] }) {
  return (
    <>
      <div aria-hidden className={clsx("cresce-x flex gap-0.5 overflow-hidden", alta ? "h-12 rounded-sm" : "h-3 rounded-pill")}>{itens.filter((i) => i.value).map((i) => <i key={i.label} className="min-w-1" style={{ flexGrow: i.value, flexBasis: 0, background: tom(itens.indexOf(i)) }} />)}</div>
      <ul className="mt-4 grid grid-cols-1 gap-2">{itens.map((i, k) => <li key={i.label} className="flex items-center gap-2.5 text-xs"><i aria-hidden className="size-2 shrink-0 rounded-pill" style={{ background: tom(k) }} /><span className="min-w-0 truncate">{i.label}</span><span className="ml-auto font-medium tabular-nums">{i.texto}</span></li>)}</ul>
    </>
  );
}

/** Anéis, um por item, do maior para o menor. */
export function Aneis({ valores, children }: { valores: number[]; children?: React.ReactNode }) {
  const max = Math.max(1, ...valores);
  return (
    <div aria-hidden className="relative size-25 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" fill="none" strokeWidth="5">{valores.map((v, i) => { const r = 46 - i * 8.5; return <g key={i}><circle cx="50" cy="50" r={r} stroke="var(--c-chart)" strokeOpacity=".12" /><circle cx="50" cy="50" r={r} pathLength="100" strokeLinecap="round" className="risca" style={{ stroke: tom(i), strokeDasharray: `${(v / max) * 78} 100` }} /></g>; })}</svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </div>
  );
}

/** Anel de porcentagem. */
export function Anel({ label, valor, max }: { label: string; valor: number; max: number }) {
  const parte = max ? Math.round((valor / max) * 100) : 0;
  return (
    <span role="meter" aria-label={label} aria-valuenow={valor} aria-valuemin={0} aria-valuemax={max} aria-valuetext={`${numero(valor)} de ${numero(max)}`} className="relative grid size-11 shrink-0 place-items-center text-2xs font-semibold">
      <svg aria-hidden viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4"><circle cx="22" cy="22" r="19" stroke="currentColor" strokeOpacity=".2" /><circle cx="22" cy="22" r="19" stroke="currentColor" pathLength="100" className="risca" style={{ strokeDasharray: `${parte} 100` }} /></svg>
      {parte}%
    </span>
  );
}
