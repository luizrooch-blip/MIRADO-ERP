import { clsx } from "clsx";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/** Linha clicável de lista: conversas, arquivos, projetos. Com href, é um link. */
export function ListRow({ icon: Icon, title, note, meta, className, href, ...props }: { icon: LucideIcon; title: string; note?: string; meta?: ReactNode; href?: string } & Omit<ComponentProps<"button">, "title">) {
  const classe = clsx("vidro-linha group flex min-h-16 w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left transition hover:bg-surface", className);
  const dentro = (
    <>
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-sm bg-accent text-on-accent"><Icon className="size-4.5" strokeWidth={1.6} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {note && <span className="block truncate text-xs text-text-muted">{note}</span>}
      </span>
      {meta && <span className="shrink-0 text-xs text-text-muted">{meta}</span>}
      {href && <ArrowUpRight aria-hidden className="size-4.5 shrink-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={1.6} />}
    </>
  );
  return href ? <Link href={href} className={classe}>{dentro}</Link> : <button type="button" className={classe} {...props}>{dentro}</button>;
}

/** Item do menu. O círculo preto do item aceso (data-pilula) é o que desliza, em useDesliza (moldura). */
export function NavItem({ icon: Icon, label, count, active, className, ...props }: { icon: LucideIcon; label: string; count?: ReactNode; active?: boolean } & ComponentProps<typeof Link>) {
  return (
    <Link aria-current={active ? "page" : undefined} title={label} className={clsx("item-menu flex h-10.5 items-center gap-2.5 rounded-[11px] pr-2 pl-1 curto:justify-center curto:px-0", active ? "font-medium text-text" : "text-text-muted hover:text-text", className)} {...props}>
      <span aria-hidden className={clsx("relative isolate grid size-8 shrink-0 place-items-center", active && "icone-cheio text-on-accent")}>{active && <span data-pilula className="absolute inset-0 -z-10 rounded-pill bg-accent" />}<Icon className="size-4.5" strokeWidth={1.6} /></span>
      <span className="truncate curto:sr-only">{label}</span>
      {count && <span aria-hidden className="ml-auto curto:hidden">{count}</span>}
    </Link>
  );
}

export type Column<T> = { key: string; title: ReactNode; cell: (row: T) => ReactNode; end?: boolean };
export function Table<T>({ caption, columns, rows, rowKey }: { caption: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string }) {
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b">{columns.map((c) => <th key={c.key} scope="col" className={clsx("px-3 py-2 font-medium text-text-muted first:pl-0 last:pr-0", c.end && "text-right")}>{c.title}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b last:border-0">
              {columns.map((c) => <td key={c.key} className={clsx("px-3 py-2.5 first:pl-0 last:pr-0", c.end && "text-right tabular-nums")}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
