import { clsx } from "clsx";
import Image from "next/image";
import { CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { iniciais } from "@/lib/formato";

/** Folha: cartão de vidro que agrupa conteúdo. A versão invertida é o destaque do grupo. */
export function Sheet({ tone = "plain", className, ...props }: ComponentProps<"section"> & { tone?: "plain" | "inverse" }) {
  return <section className={clsx("min-w-0 rounded-lg p-5 sm:p-6", tone === "inverse" ? "preto" : "vidro", className)} {...props} />;
}

export function SheetHeader({ title, note, action }: { title: string; note?: string; action?: React.ReactNode }) {
  return (
    <header className="mb-5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-[-0.02em]">{title}</h2>
        {note && <p className="mt-0.5 text-xs text-text-muted">{note}</p>}
      </div>
      {action}
    </header>
  );
}

const icons = { neutral: CircleDashed, success: CircleCheck, warning: TriangleAlert };
export function Badge({ tone, children }: { tone?: keyof typeof icons; children: React.ReactNode }) {
  const Icon = tone && icons[tone];
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-pill bg-sunken px-2 py-0.5 text-xs font-semibold text-text")}>
      {Icon && <Icon aria-hidden className={clsx("size-3.5", tone === "success" && "text-success", tone === "warning" && "text-warning", tone === "neutral" && "text-text-muted")} />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 32, foto }: { name: string; size?: number; foto?: string }) {
  if (foto) return <Image src={foto} alt={name} width={size} height={size} unoptimized style={{ width: size, height: size }} className="shrink-0 rounded-pill bg-sunken object-cover" />;
  return <span role="img" aria-label={name} style={{ width: size, height: size, fontSize: size * 0.38 }} className="inline-grid shrink-0 place-items-center rounded-pill bg-sunken font-semibold text-text">{iniciais(name)}</span>;
}

export type Stat = { label: string; value: string; delta?: string; destaque?: boolean; extra?: React.ReactNode };
/** Indicadores em cartões; o de destaque fica invertido. */
export function StatStrip({ items }: { items: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {items.map((s) => (
        <div key={s.label} className={clsx("flex min-w-0 flex-col rounded-lg p-4 sm:p-5", s.destaque ? "preto" : "vidro")}>
          <dt className={s.destaque ? "text-on-inverse-muted" : "text-text-muted"}>{s.label}</dt>
          <dd className="wide mt-2 text-xl font-semibold sm:text-display">{s.value}</dd>
          {s.delta && <dd className={s.destaque ? "text-on-inverse-muted" : "text-text-muted"}>{s.delta}</dd>}
          {s.extra && <dd className="mt-3">{s.extra}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Meter({ label, value, max, text, inverse }: { label: string; value: number; max: number; text?: string; inverse?: boolean }) {
  return (
    <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-valuetext={text} className={clsx("h-1.5 overflow-hidden rounded-pill", inverse ? "bg-on-inverse/20" : "bg-sunken")}>
      <div className={clsx("cresce-x h-full rounded-pill", inverse ? "bg-on-inverse" : "bg-accent")} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={clsx("animate-[breathe_1.6s_ease-in-out_infinite] rounded-sm bg-sunken", className)} />;
}

/** Estado vazio ou de erro: diz o que houve e o que fazer. */
export function Notice({ title, children, action, tone = "empty" }: { title: string; children: React.ReactNode; action?: React.ReactNode; tone?: "empty" | "error" }) {
  return (
    <div role={tone === "error" ? "alert" : undefined} className="flex flex-col items-start gap-1 vidro rounded-lg p-6">
      <p className="flex items-center gap-2 text-base font-semibold">
        {tone === "error" && <TriangleAlert aria-hidden className="size-4 text-danger" />}
        {title}
      </p>
      <p className="max-w-prose text-text-muted">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
