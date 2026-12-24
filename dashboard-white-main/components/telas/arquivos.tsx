"use client";
import { Download, FilePlus, FileText, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { BarList } from "@/components/charts/charts";
import { Quando, Topo } from "@/components/topo";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Escolha, Vista } from "@/components/ui/filtros";
import { Table } from "@/components/ui/list";
import { Confirm, Segments } from "@/components/ui/overlay";
import { Meter, Notice, Sheet, SheetHeader } from "@/components/ui/surface";
import { criarDocumento, excluirArquivos } from "@/lib/acoes";
import { nomeTipo, nomesTipo, type Arquivo, type OpcaoProjeto, type TipoArquivo } from "@/lib/data/tipos";
import { ACEITOS, enviarArquivos } from "@/lib/enviar";
import { contar, contem, tamanho } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

export function Arquivos({ lista, projetos, limite, inicial = "", edita }: { edita: boolean; lista: Arquivo[]; limite: number; projetos: OpcaoProjeto[]; inicial?: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<"todos" | TipoArquivo>("todos");
  const [projeto, setProjeto] = useState(inicial);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState("recente");
  const [grade, setGrade] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [excluir, setExcluir] = useState(false);
  const [pendente, rodar] = useAcao();
  const [criando, criar] = useAcao();
  const [enviando, enviar] = useTransition();
  const achados = lista.filter((a) => (tipo === "todos" || a.tipo === tipo) && (!projeto || a.projetoId === projeto) && contem(a.nome, busca))
    .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }) : ordem === "tamanho" ? b.tamanho - a.tamanho : b.em - a.em));
  const sel = marcados.filter((id) => achados.some((a) => a.id === id));
  const usado = lista.reduce((s, a) => s + a.tamanho, 0);
  const tipos = [...new Set(lista.map((a) => a.tipo))];
  const somar = (nome: (a: Arquivo) => string) => { const m = new Map<string, number>(); lista.forEach((a) => m.set(nome(a), (m.get(nome(a)) ?? 0) + a.tamanho)); return [...m].map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value).slice(0, 5); };
  const nomeProjeto = (a: Arquivo) => projetos.find((p) => p.id === a.projetoId)?.nome;
  const caixa = (a: Arquivo) => <input type="checkbox" aria-label={`Marcar ${a.nome}`} className="block size-4 accent-accent" checked={sel.includes(a.id)} onChange={() => marcar(a.id)} />;
  const nome = (a: Arquivo) => a.tipo === "documento" ? <Link href={`/documentos/${a.id}`} className="font-semibold underline-offset-4 hover:underline">{a.nome}</Link> : <a href={`/api/arquivos/${a.id}`} aria-label={`Baixar ${a.nome}`} className="inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline">{a.nome}<Download aria-hidden className="size-3.5 shrink-0 text-text-muted" /></a>;
  const marcar = (id: string) => setMarcados(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

  return (
    <>
      <Topo titulo="Arquivos" nota="Documentos e arquivos do espaço, num lugar só.">
        {edita && <><Button loading={enviando || pendente} onClick={() => entrada.current?.click()}><Upload />{enviando ? "Enviando" : "Enviar arquivo"}</Button>
        <Button variant="primary" loading={criando} onClick={() => criar(() => criarDocumento(), { depois: (id) => router.push(`/documentos/${id}`) })}><FilePlus />Novo documento</Button></>}
        <input ref={entrada} type="file" multiple hidden accept={ACEITOS} onChange={(e) => {
          const todos = [...(e.target.files ?? [])];
          if (todos.length) enviar(async () => { try { await enviarArquivos(todos, projeto || undefined); toast(contar(todos.length, "arquivo enviado", "arquivos enviados")); } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não deu certo. Tente de novo."); } });
          e.target.value = "";
        }} />
      </Topo>
      {lista.length === 0 ? <Notice title="Nenhum arquivo ainda" action={edita && <Button onClick={() => entrada.current?.click()}>Enviar arquivo</Button>}>Envie um arquivo ou comece um documento em branco.</Notice> : (
        <div className="grid grid-cols-1 gap-6">
        <div className="grid grid-cols-1 gap-6 max-lg:order-1 lg:grid-cols-3">
          <Sheet className="flex flex-col"><SheetHeader title="Espaço usado" /><p className="wide text-xl font-semibold sm:text-display">{tamanho(usado)}</p><p className="mb-5 text-text-muted">de {tamanho(limite)}, em {contar(lista.length, "arquivo", "arquivos")}</p><div className="mt-auto"><Meter label="Espaço usado" value={usado} max={limite} text={`${tamanho(usado)} de ${tamanho(limite)}`} /></div></Sheet>
          <Sheet><SheetHeader title="Espaço por tipo" /><BarList items={somar((a) => nomesTipo[a.tipo])} format={tamanho} /></Sheet>
          <Sheet><SheetHeader title="Espaço por projeto" /><BarList items={somar((a) => nomeProjeto(a) ?? "Sem projeto")} format={tamanho} /></Sheet>
        </div>
        <Sheet>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Segments label="Filtrar por tipo" value={tipo} onChange={setTipo} items={[{ value: "todos" as const, label: "Todos" }, ...tipos.map((t) => ({ value: t, label: nomesTipo[t] }))]} />
            <div className="flex w-full flex-wrap gap-3 xl:ml-auto xl:w-auto"><SearchInput label="Buscar arquivos" className="w-full sm:w-auto sm:min-w-40 sm:flex-1" value={busca} onChange={(e) => setBusca(e.target.value)} /><Escolha label="Filtrar por projeto" value={projeto} onChange={setProjeto} opcoes={[["", "Todos os projetos"], ...projetos.map((p): [string, string] => [p.id, p.nome])]} /><Escolha label="Ordenar por" value={ordem} onChange={setOrdem} opcoes={[["recente", "Recentes"], ["nome", "Nome"], ["tamanho", "Tamanho"]]} /><Vista grade={grade} onChange={setGrade} /></div>
          </div>
          {edita && sel.length > 0 && <div className="mb-3 flex items-center gap-3 rounded-md bg-sunken px-3 py-2"><span className="font-semibold">{contar(sel.length, "marcado", "marcados")}</span><Button size="sm" variant="danger" className="ml-auto" onClick={() => setExcluir(true)}><Trash2 />Excluir</Button></div>}
          {achados.length === 0 ? <Notice title="Nenhum arquivo encontrado" action={<Button onClick={() => { setTipo("todos"); setProjeto(""); setBusca(""); }}>Limpar filtros</Button>}>Tente outra palavra ou outro filtro.</Notice> : grade ? (
            <ul aria-label="Arquivos" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{achados.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 vidro-linha rounded-[18px] p-4">
                <div className="flex items-start justify-between"><span aria-hidden className="grid size-9 place-items-center rounded-sm bg-accent text-on-accent"><FileText className="size-4" /></span>{edita && caixa(a)}</div>
                <div className="min-w-0 wrap-anywhere">{nome(a)}<p className="truncate text-text-muted">{nomeTipo[a.tipo]}, {nomeProjeto(a) ?? "sem projeto"}</p></div>
                <p className="mt-auto flex justify-between gap-3 text-text-muted"><span>{tamanho(a.tamanho)}</span><Quando em={a.em} /></p>
              </li>
            ))}</ul>
          ) : (
            <Table caption="Arquivos" rows={achados} rowKey={(a) => a.id} columns={[
              ...(!edita ? [] : [{ key: "m", title: <input type="checkbox" aria-label="Marcar todos" className="block size-4 accent-accent" checked={sel.length === achados.length} onChange={() => setMarcados(sel.length === achados.length ? [] : achados.map((a) => a.id))} />, cell: caixa }]),
              { key: "n", title: "Nome", cell: nome },
              { key: "t", title: "Tipo", cell: (a) => nomeTipo[a.tipo] }, { key: "p", title: "Projeto", cell: (a) => nomeProjeto(a) ?? "Nenhum" },
              { key: "k", title: "Tamanho", end: true, cell: (a) => <span className="whitespace-nowrap">{tamanho(a.tamanho)}</span> }, { key: "e", title: "Mexido", end: true, cell: (a) => <Quando em={a.em} /> },
            ]} />
          )}
        </Sheet>
        </div>
      )}
      <Confirm open={excluir} onOpenChange={setExcluir} title={sel.length === 1 ? "Excluir este arquivo?" : `Excluir ${sel.length} arquivos?`} note="Não dá para desfazer." action="Excluir" onConfirm={() => rodar(() => excluirArquivos(sel), { aviso: contar(sel.length, "arquivo excluído", "arquivos excluídos"), depois: () => setMarcados([]) })} />
    </>
  );
}
