"use client";
import { FileText, Globe, Plus, RefreshCw, Trash2, Type } from "lucide-react";
import { useState } from "react";
import { BarList } from "@/components/charts/charts";
import { Quando, Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Input, SearchInput, Select, Textarea } from "@/components/ui/field";
import { Escolha, Vista } from "@/components/ui/filtros";
import { Confirm, Modal, Segments, useModal } from "@/components/ui/overlay";
import { Badge, Notice, Sheet, SheetHeader } from "@/components/ui/surface";
import { adicionarFonte, atualizarFonte, excluirFonte } from "@/lib/acoes";
import type { Arquivo, Fonte, OpcaoProjeto } from "@/lib/data/tipos";
import { contar, contem } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

const nomes = { site: "Sites", arquivo: "Arquivos", texto: "Textos" };
const icones = { arquivo: FileText, site: Globe, texto: Type };
export function Conhecimento({ lista, projetos, arquivos, edita }: { edita: boolean; lista: Fonte[]; projetos: OpcaoProjeto[]; arquivos: Arquivo[] }) {
  const modal = useModal();
  const [tipo, setTipo] = useState<Fonte["tipo"]>("site");
  const [filtro, setFiltro] = useState<"todas" | Fonte["tipo"]>("todas");
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState("recente");
  const [grade, setGrade] = useState(false);
  const [excluir, setExcluir] = useState<Fonte | null>(null);
  const [pendente, rodar] = useAcao();
  const achadas = lista.filter((f) => (filtro === "todas" || f.tipo === filtro) && contem(`${f.nome} ${f.local}`, busca))
    .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }) : ordem === "tipo" ? a.tipo.localeCompare(b.tipo) || b.em - a.em : b.em - a.em));
  const nomeProjeto = (f: Fonte) => projetos.find((p) => p.id === f.projetoId)?.nome ?? "Todos os projetos";
  const somar = (nome: (f: Fonte) => string) => { const m = new Map<string, number>(); lista.forEach((f) => m.set(nome(f), (m.get(nome(f)) ?? 0) + 1)); return [...m].map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value).slice(0, 5); };
  const selo = (f: Fonte) => <Badge tone={f.status === "erro" ? "warning" : "success"}>{f.status === "erro" ? "Não atualizou" : "Pronta"}</Badge>;
  const acoes = (f: Fonte) => edita && <span className="flex">{f.tipo === "site" && <IconButton size="sm" label={`Atualizar ${f.nome}`} onClick={() => rodar(() => atualizarFonte(f.id), { aviso: "Fonte atualizada" })}><RefreshCw /></IconButton>}<IconButton size="sm" label={`Excluir ${f.nome}`} onClick={() => setExcluir(f)}><Trash2 /></IconButton></span>;
  const servem = arquivos.filter((a) => a.tipo === "documento" || a.tipo === "pdf" || /\.(txt|md|csv)$/i.test(a.nome));
  const erros = lista.filter((f) => f.status === "erro").length;
  return (
    <>
      <Topo titulo="Conhecimento" nota="Textos, sites e arquivos que a IA consulta antes de responder.">{edita && <Button variant="primary" onClick={modal.abrir}><Plus />Adicionar fonte</Button>}</Topo>
      {lista.length === 0 ? <Notice title="Nenhuma fonte ainda" action={edita && <Button onClick={modal.abrir}>Adicionar fonte</Button>}>Comece pelo tom de voz da marca ou pelo site do cliente.</Notice> : (
        <div className="grid grid-cols-1 gap-6">
        <div className="grid grid-cols-1 gap-6 max-lg:order-1 lg:grid-cols-3">
          <Sheet><SheetHeader title="Fontes" /><p className="wide text-xl font-semibold sm:text-display">{lista.length}</p><p className="text-text-muted">{erros ? `${contar(erros, "precisa", "precisam")} de atenção` : lista.length === 1 ? "Pronta para a IA usar" : "Todas prontas para a IA usar"}</p></Sheet>
          <Sheet><SheetHeader title="Por tipo" /><BarList items={somar((f) => nomes[f.tipo])} /></Sheet>
          <Sheet><SheetHeader title="Por projeto" /><BarList items={somar(nomeProjeto)} /></Sheet>
        </div>
        <Sheet>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Segments label="Filtrar por tipo" value={filtro} onChange={setFiltro} items={[{ value: "todas", label: "Todas" }, { value: "site", label: "Sites" }, { value: "arquivo", label: "Arquivos" }, { value: "texto", label: "Textos" }]} />
            <div className="flex w-full flex-wrap gap-3 lg:ml-auto lg:w-auto"><SearchInput label="Buscar fontes" className="w-full sm:w-auto sm:min-w-40 sm:flex-1" value={busca} onChange={(e) => setBusca(e.target.value)} /><Escolha label="Ordenar por" value={ordem} onChange={setOrdem} opcoes={[["recente", "Recentes"], ["nome", "Nome"], ["tipo", "Tipo"]]} /><Vista grade={grade} onChange={setGrade} /></div>
          </div>
          {achadas.length === 0 ? <Notice title="Nenhuma fonte encontrada" action={<Button onClick={() => { setFiltro("todas"); setBusca(""); }}>Limpar filtros</Button>}>Tente outra palavra ou outro filtro.</Notice> : grade ? (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{achadas.map((f) => {
              const I = icones[f.tipo];
              return (
                <li key={f.id} className="flex flex-col gap-3 vidro-linha rounded-[18px] p-4">
                  <div className="flex items-start justify-between"><span aria-hidden className="grid size-9 place-items-center rounded-sm bg-accent text-on-accent"><I className="size-4" /></span>{selo(f)}</div>
                  <div className="min-w-0"><p className="font-semibold wrap-anywhere">{f.nome}</p><p className="truncate text-text-muted">{nomeProjeto(f)}</p><p className="truncate text-text-muted">{f.local}</p></div>
                  <div className="mt-auto flex min-h-8 items-center justify-between gap-3 text-text-muted"><Quando em={f.em} />{acoes(f)}</div>
                </li>
              );
            })}</ul>
          ) : (
            <ul className="divide-y">{achadas.map((f) => {
              const I = icones[f.tipo];
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <I aria-hidden className="size-4 shrink-0 text-text-muted" />
                  <div className="min-w-0 flex-1 basis-48"><p className="truncate font-semibold">{f.nome}</p><p className="truncate text-text-muted">{nomeProjeto(f)}, {f.local}</p></div>
                  {selo(f)}
                  <span className="text-text-muted"><Quando em={f.em} /></span>
                  {acoes(f)}
                </li>
              );
            })}</ul>
          )}
        </Sheet>
        </div>
      )}
      <Modal title="Adicionar fonte" open={modal.open} onOpenChange={modal.onOpenChange}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), v = (c: string) => String(f.get(c) ?? ""); rodar(() => adicionarFonte({ nome: v("nome"), tipo, local: v("local"), projetoId: v("projeto") || undefined }), { aviso: "Fonte adicionada", depois: modal.fechar }); }}>
          <Segments label="Tipo de fonte" value={tipo} onChange={setTipo} items={[{ value: "site", label: "Site" }, { value: "arquivo", label: "Arquivo" }, { value: "texto", label: "Texto" }]} />
          <Input label="Nome" name="nome" required maxLength={80} />
          {tipo === "site" ? <Input key="s" label="Endereço" name="local" type="url" required placeholder="https://" /> : tipo === "texto" ? <Textarea key="t" label="Texto" name="local" required rows={5} maxLength={8000} /> : <Select key="a" label="Arquivo" name="local" required hint={servem.length ? "Documentos, PDFs e arquivos de texto." : "Crie um documento ou envie um PDF ou arquivo de texto em Arquivos primeiro."}>{servem.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Select>}
          <Select label="Usar em" name="projeto"><option value="">Todos os projetos</option>{projetos.filter((p) => !p.arquivado).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Select>
          <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Adicionar fonte</Button>
        </form>
      </Modal>
      <Confirm open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} title="Excluir esta fonte?" note={`A IA deixa de consultar “${excluir?.nome ?? ""}”.`} action="Excluir fonte" onConfirm={() => { const alvo = excluir!.id; rodar(() => excluirFonte(alvo), { aviso: "Fonte excluída" }); }} />
    </>
  );
}
