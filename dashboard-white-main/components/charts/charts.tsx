"use client";
import { clsx } from "clsx";
import { Table2, ChartNoAxesColumn } from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { IconButton } from "@/components/ui/button";
import { Table } from "@/components/ui/list";
import { SheetHeader } from "@/components/ui/surface";
import { marcas } from "@/lib/marcas";

const n = new Intl.NumberFormat("pt-BR");
export type Serie = { key: string; label: string; quiet?: boolean };
export type Ponto = { nome: string } & Record<string, string | number>;

const tick = { fill: "var(--c-text-muted)", fontSize: 12 };
const eixoX = { dataKey: "nome", tickLine: false, axisLine: { stroke: "var(--c-border)" }, tick, tickMargin: 8 };
const eixoY = { width: 44, tickLine: false, axisLine: false, tick, tickFormatter: (v: number) => n.format(v) };
const cor = (s: Serie) => (s.quiet ? "var(--c-chart-quiet)" : "var(--c-chart)");

function Dica({ active, label, payload, series, unidade }: { active?: boolean; label?: ReactNode; payload?: readonly { dataKey?: unknown; value?: unknown }[]; series: Serie[]; unidade: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md bg-surface px-3 py-2 text-text shadow-pop">
      <p className="text-text-muted">{label}</p>
      {series.map((s) => {
        const v = payload.find((p) => p.dataKey === s.key)?.value;
        return v == null ? null : <p key={s.key} className="flex items-center gap-2"><i aria-hidden className="h-0.5 w-3" style={{ background: cor(s) }} /><strong className="font-semibold">{n.format(Number(v))}</strong> {series.length > 1 ? s.label.toLowerCase() : unidade}</p>;
      })}
    </div>
  );
}

/** Gráfico com título, legenda e versão em tabela. */
export function Grafico({ tipo, titulo, nota, dados, series, unidade }: { tipo: "linha" | "coluna"; titulo: string; nota?: string; dados: Ponto[]; series: Serie[]; unidade: string }) {
  const [tabela, setTabela] = useState(false);
  const ticks = marcas(Math.max(0, ...dados.flatMap((d) => series.map((s) => Number(d[s.key])))));
  const y = <YAxis {...eixoY} ticks={ticks} domain={[0, ticks[ticks.length - 1] || 1]} />;
  const dica = <Tooltip cursor={tipo === "linha" ? { stroke: "var(--c-border-input)" } : { fill: "var(--c-sunken)" }} content={(p) => <Dica active={p.active} label={p.label} payload={p.payload} series={series} unidade={unidade} />} />;
  const grade = <CartesianGrid vertical={false} stroke="var(--c-border)" />;
  return (
    <>
      <SheetHeader title={titulo} note={nota} action={<IconButton size="sm" label={tabela ? "Ver em gráfico" : "Ver em tabela"} onClick={() => setTabela(!tabela)}>{tabela ? <ChartNoAxesColumn /> : <Table2 />}</IconButton>} />
      {tabela ? (
        <Table caption={titulo} rows={dados} rowKey={(r) => r.nome} columns={[{ key: "nome", title: "Período", cell: (r) => r.nome }, ...series.map((s) => ({ key: s.key, title: s.label, end: true, cell: (r: Ponto) => n.format(Number(r[s.key])) }))]} />
      ) : (
        <>
          {series.length > 1 && <ul className="mb-3 flex flex-wrap gap-4 text-text-muted">{series.map((s) => <li key={s.key} className="flex items-center gap-2"><i aria-hidden className="h-0.5 w-4" style={{ background: cor(s) }} />{s.label}</li>)}</ul>}
          <div className="h-56">
            {/* O Recharts sorteia um id ao montar; o Suspense deixa isso para o navegador. */}
            <Suspense>
            <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height: 224 }}>
              {tipo === "linha" ? (
                <LineChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} accessibilityLayer>
                  {grade}<XAxis {...eixoX} />{y}{dica}
                  {[...series].sort((a, b) => Number(!!b.quiet) - Number(!!a.quiet)).map((s) => <Line key={s.key} type="monotone" dataKey={s.key} stroke={cor(s)} strokeWidth={2} strokeLinecap="round" dot={false} activeDot={{ r: 5, stroke: "var(--c-surface)", strokeWidth: 2, fill: cor(s) }} isAnimationActive={false} />)}
                </LineChart>
              ) : (
                <BarChart data={dados} margin={{ top: 8, right: 8, bottom: 0, left: -8 }} accessibilityLayer>
                  {grade}<XAxis {...eixoX} />{y}{dica}
                  {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={cor(s)} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
                </BarChart>
              )}
            </ResponsiveContainer>
            </Suspense>
          </div>
        </>
      )}
    </>
  );
}

/** Barras com nome e valor: substitui a rosca, porque compara melhor e não depende de cor. */
export function BarList({ items, format = (v) => n.format(v) }: { items: { label: string; value: number }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="grid grid-cols-1 gap-4">
      {/* Dois projetos ou pessoas podem ter o mesmo nome. */}
      {items.map((i, k) => (
        <li key={k}>
          <div className="mb-1.5 flex justify-between gap-4"><span className="min-w-0 truncate">{i.label}</span><span className="font-semibold tabular-nums">{format(i.value)}</span></div>
          <div aria-hidden className={clsx("h-2 rounded-pill bg-chart")} style={{ width: `${(i.value / max) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}
