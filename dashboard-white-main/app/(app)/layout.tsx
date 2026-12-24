import { ChevronDown, Zap } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Avisos } from "@/components/avisos";
import { Busca } from "@/components/busca";
import { Moldura } from "@/components/moldura";
import { Sair } from "@/components/sair";
import { Avatar, Skeleton } from "@/components/ui/surface";
import * as dados from "@/lib/data";
import { nomesPapel } from "@/lib/data/tipos";
import { contar, numero } from "@/lib/formato";

// Se os dados falharem, o menu continua no ar; quem avisa do erro é a tela.
const ou = <T,>(p: Promise<T>, padrao: T) => p.catch((e) => { if (e?.digest || e?.name !== "Error") throw e; return padrao; });

async function BuscaComDados() {
  const i = await ou(dados.indice(), { projetos: [], conversas: [], documentos: [] });
  return <Busca projetos={i.projetos.map((p) => ({ id: p.id, label: p.nome }))} conversas={i.conversas.map((c) => ({ id: c.id, label: c.titulo }))} documentos={i.documentos.map((d) => ({ id: d.id, label: d.titulo }))} />;
}
async function AvisosComDados() {
  return <Avisos avisos={await ou(dados.avisos(), [])} />;
}
const lerConta = () => ou<Awaited<ReturnType<typeof dados.conta>> | null>(dados.conta(), null);
async function Conta() {
  const [c, saldo] = await Promise.all([lerConta(), ou(dados.saldo(), null)]);
  if (!c) return null;
  return (
    <div className="grid grid-cols-1 gap-3.5">
    {saldo != null && <Link href="/cobranca" title={`${numero(saldo)} créditos`} className="raised flex min-h-14 items-center gap-3.5 rounded-md px-3.5 py-2 transition curto:justify-center curto:px-0"><Zap aria-hidden className="size-4.5" strokeWidth={1.6} /><span className="curto:sr-only"><strong className="block text-base leading-5 font-semibold tabular-nums">{numero(saldo)}</strong><span className="block text-xs">créditos</span></span><ChevronDown aria-hidden className="ml-auto size-4 -rotate-90 curto:hidden" strokeWidth={1.6} /></Link>}
    <div className="flex items-center gap-3 px-2 curto:flex-col curto:px-0">
      <Avatar name={c.nome} foto={c.foto} />
      <div className="min-w-0 flex-1 curto:sr-only"><p className="truncate font-semibold">{c.nome}</p><p className="truncate text-2xs text-text-muted">{nomesPapel[c.papel]}</p></div>
      <Sair />
    </div>
    </div>
  );
}
async function Espaco() {
  const [c, time] = await Promise.all([lerConta(), ou(dados.equipe(), null)]);
  if (!c) return null;
  const pessoas = time?.lista.filter((p) => p.status === "ativa").length ?? 1;
  return (
    <Link href="/configuracoes" title={c.espaco} className="flex min-h-14 items-center gap-2.5 rounded-md border p-2 transition hover:bg-surface curto:justify-center curto:border-0 curto:p-0">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-sm border bg-sunken font-serif text-lg leading-none">{c.espaco[0]?.toUpperCase()}</span>
      <span className="min-w-0 flex-1 curto:sr-only"><strong className="block truncate text-xs font-semibold">{c.espaco}</strong><span className="block truncate text-2xs text-text-muted">{c.plano} · {contar(pessoas, "pessoa", "pessoas")}</span></span>
      <ChevronDown aria-hidden className="size-4 shrink-0 -rotate-90 curto:hidden" strokeWidth={1.6} />
    </Link>
  );
}
async function Eu() {
  const c = await lerConta();
  return c && <Link href="/configuracoes" aria-label="Sua conta" title="Sua conta" className="raised hidden size-10.5 shrink-0 place-items-center rounded-pill transition sm:grid"><Avatar name={c.nome} foto={c.foto} size={30} /></Link>;
}
async function Contagem() {
  const n = (await ou(dados.projetos(), [])).filter((p) => !p.arquivado).length;
  return n > 0 && <span className="grid h-5.5 min-w-5.5 place-items-center rounded-[6px] border px-1 text-2xs tabular-nums">{n}</span>;
}

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <Moldura busca={<Suspense fallback={<Busca />}><BuscaComDados /></Suspense>} avisos={<Suspense fallback={<Avisos avisos={[]} />}><AvisosComDados /></Suspense>} conta={<Suspense fallback={<Skeleton className="mx-3 h-8" />}><Conta /></Suspense>}
      espaco={<Suspense fallback={<Skeleton className="h-14 rounded-md" />}><Espaco /></Suspense>} eu={<Suspense fallback={<Skeleton className="hidden size-10.5 rounded-pill sm:block" />}><Eu /></Suspense>} contagem={<Suspense fallback={null}><Contagem /></Suspense>}>
      {children}
    </Moldura>
  );
}
