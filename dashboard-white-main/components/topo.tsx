import { quando } from "@/lib/formato";
import { grupos } from "@/lib/rotas";

/** Abertura da tela: letreiro, título grande, uma frase e as ações. */
export function Topo({ acima, titulo, nota, children }: { acima?: string; titulo: string; nota?: string; children?: React.ReactNode }) {
  const letreiro = acima ?? grupos.find((g) => g.itens.some((i) => i.label === titulo))?.titulo;
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div className="min-w-0">
        {letreiro && <p className="letreiro mb-3 text-text-muted">{letreiro}</p>}
        <h1 className="wide text-xl font-semibold wrap-anywhere sm:text-display">{titulo}</h1>
        {nota && <p className="mt-2.5 max-w-prose text-text-muted">{nota}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </header>
  );
}

export function Quando({ em }: { em: number }) {
  return <time dateTime={new Date(em).toISOString()} suppressHydrationWarning className="whitespace-nowrap">{quando(em)}</time>;
}
