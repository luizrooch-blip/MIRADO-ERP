"use client";
import { Copy, Heart, Trash2 } from "lucide-react";
import { useState } from "react";
import { Estampa, razao } from "@/components/estampa";
import { Quando, Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";
import { Confirm, Modal, Segments } from "@/components/ui/overlay";
import { Notice, Sheet, Skeleton } from "@/components/ui/surface";
import { excluirImagem, favoritarImagem, gerarImagens } from "@/lib/acoes";
import { type Imagem, type Proporcao, type OpcaoProjeto } from "@/lib/data/tipos";
import { contar } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

const proporcoes: { value: Proporcao; label: string }[] = [{ value: "1:1", label: "Quadrada" }, { value: "4:3", label: "Foto" }, { value: "16:9", label: "Larga" }, { value: "9:16", label: "Alta" }];

export function Imagens({ lista, projetos, edita }: { edita: boolean; lista: Imagem[]; projetos: OpcaoProjeto[] }) {
  const [descricao, setDescricao] = useState("");
  const [proporcao, setProporcao] = useState<Proporcao>("1:1");
  const [quantidade, setQuantidade] = useState<"1" | "2" | "3" | "4">("2");
  const [destino, setDestino] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "favoritas">("todas");
  const [projeto, setProjeto] = useState("");
  const [aberta, setAberta] = useState<string | null>(null);
  const [excluir, setExcluir] = useState<Imagem | null>(null);
  const [gerando, gerar] = useAcao();
  const [, rodar] = useAcao();
  const [vindo, setVindo] = useState(0);
  const n = Number(quantidade);
  const achadas = lista.filter((i) => (filtro === "todas" || i.favorita) && (!projeto || i.projetoId === projeto));
  const atual = lista.find((i) => i.id === aberta);
  const criar = (e: { descricao: string; proporcao: Proporcao; quantidade: number; projetoId?: string }) => { setVindo(e.quantidade); gerar(() => gerarImagens(e), { aviso: e.quantidade === 1 ? "Imagem criada" : "Imagens criadas" }); };
  const coracao = (i: Imagem) => <IconButton size="sm" variant="secondary" aria-pressed={i.favorita} label={i.favorita ? "Tirar dos favoritos" : "Favoritar"} onClick={() => rodar(() => favoritarImagem(i.id))}><Heart fill={i.favorita ? "currentColor" : "none"} /></IconButton>;

  return (
    <>
      <Topo titulo="Imagens" nota="A criação por IA ainda não foi ligada: o resultado é um desenho de amostra e não gasta créditos." />
      {edita && <Sheet className="mb-8">
        <form method="post" className="grid gap-5" onSubmit={(e) => { e.preventDefault(); criar({ descricao, proporcao, quantidade: n, projetoId: destino || undefined }); }}>
          <Textarea label="Descrição" required maxLength={500} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: fachada de padaria ao amanhecer, vista de cima" />
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="grid max-w-full gap-1.5"><span className="font-semibold">Formato</span><Segments label="Formato" value={proporcao} onChange={setProporcao} items={proporcoes} /></div>
            <div className="grid grid-cols-1 gap-1.5"><span className="font-semibold">Quantas</span><Segments label="Quantas imagens" value={quantidade} onChange={setQuantidade} items={(["1", "2", "3", "4"] as const).map((v) => ({ value: v, label: v }))} /></div>
            <div className="w-full sm:w-48"><Select label="Projeto" value={destino} onChange={(e) => setDestino(e.target.value)}><option value="">Nenhum</option>{projetos.filter((p) => !p.arquivado).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Select></div>
            <Button type="submit" variant="primary" loading={gerando} disabled={!descricao.trim()} className="sm:ml-auto">{gerando ? "Criando" : "Criar amostra"}</Button>
          </div>
        </form>
      </Sheet>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-base font-semibold">Galeria</h2>
        <Segments label="Filtrar galeria" value={filtro} onChange={setFiltro} items={[{ value: "todas", label: "Todas" }, { value: "favoritas", label: "Favoritas" }]} />
        <select aria-label="Filtrar por projeto" value={projeto} onChange={(e) => setProjeto(e.target.value)} className="raised h-11 max-w-full rounded-pill px-4 text-base font-medium sm:text-sm"><option value="">Todos os projetos</option>{projetos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      </div>
      {achadas.length === 0 && !gerando ? <Notice title={lista.length ? "Nenhuma imagem neste filtro" : "Sua galeria está vazia"}>{lista.length ? "Escolha outro filtro para ver as demais." : "Descreva uma imagem acima e ela aparece aqui."}</Notice> : (
        <ul className="columns-2 gap-4 lg:columns-4">
          {gerando && Array.from({ length: vindo }, (_, i) => <li key={`g${i}`} className="mb-4 break-inside-avoid" style={{ aspectRatio: razao[proporcao] }}><Skeleton className="size-full rounded-lg" /></li>)}
          {achadas.map((i) => (
            <li key={i.id} className="group relative mb-4 break-inside-avoid">
              <button type="button" onClick={() => setAberta(i.id)} className="raised block w-full overflow-hidden rounded-lg" aria-label={`Abrir ${i.descricao}`} style={{ aspectRatio: razao[i.proporcao] }}><Estampa semente={i.semente} proporcao={i.proporcao} className="size-full" /></button>
              <div className={`absolute top-2 right-2 transition ${i.favorita ? "" : "lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100"}`}>{coracao(i)}</div>
            </li>
          ))}
        </ul>
      )}
      <Modal title={atual?.descricao ?? "Imagem"} open={!!atual} onOpenChange={(o) => !o && setAberta(null)}>
        {atual && (
          <>
            <div className="mx-auto max-h-[44vh] max-w-full overflow-hidden rounded-md" style={{ aspectRatio: razao[atual.proporcao], height: "44vh" }}><Estampa semente={atual.semente} proporcao={atual.proporcao} rotulo={atual.descricao} className="size-full" /></div>
            <p className="mt-3 text-text-muted">{projetos.find((p) => p.id === atual.projetoId)?.nome ?? "Sem projeto"}, <Quando em={atual.em} /></p>
            <div className="mt-4 flex flex-wrap items-center gap-3">{coracao(atual)}{edita && <><Button size="sm" loading={gerando} onClick={() => { criar({ descricao: atual.descricao, proporcao: atual.proporcao, quantidade: 1, projetoId: atual.projetoId }); setAberta(null); }}><Copy />Criar variação</Button><Button size="sm" variant="ghost" className="ml-auto text-danger" onClick={() => { setExcluir(atual); setAberta(null); }}><Trash2 />Excluir</Button></>}</div>
          </>
        )}
      </Modal>
      <Confirm open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} title="Excluir esta imagem?" note="Não dá para desfazer." action="Excluir imagem" onConfirm={() => { const alvo = excluir!.id; rodar(() => excluirImagem(alvo), { aviso: "Imagem excluída" }); }} />
      <p className="sr-only" role="status">{gerando ? "Criando imagens" : contar(achadas.length, "imagem", "imagens")}</p>
    </>
  );
}
