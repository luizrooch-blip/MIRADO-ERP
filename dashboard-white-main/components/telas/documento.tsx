"use client";
import { ArrowDownToLine, BookOpen, ChevronDown, Copy, ExternalLink, History, Languages, ListCollapse, Pencil, Share2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Quando } from "@/components/topo";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Input, Switch } from "@/components/ui/field";
import { Menu, Modal } from "@/components/ui/overlay";
import { Notice, Sheet } from "@/components/ui/surface";
import { compartilharDocumento, ligarFonte, salvarDocumento } from "@/lib/acoes";
import { CUSTO_TEXTO, type Documento, type Fonte } from "@/lib/data/tipos";
import { contar } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";
import { idiomas, type AcaoTexto, type IdiomaTexto } from "@/lib/ia";

const ajudas: { acao: AcaoTexto; label: string; icon: typeof Pencil }[] = [{ acao: "continuar", label: "Continuar", icon: ArrowDownToLine }, { acao: "resumir", label: "Resumir", icon: ListCollapse }, { acao: "reescrever", label: "Reescrever", icon: Pencil }];

function Traduzir({ ocupado, parado, aoEscolher }: { ocupado: boolean; parado: boolean; aoEscolher: (i: IdiomaTexto) => void }) {
  return <Menu trigger={<Button size="sm" loading={ocupado} disabled={parado}>{!ocupado && <Languages />}Traduzir<ChevronDown /></Button>} items={(Object.keys(idiomas) as IdiomaTexto[]).map((i) => ({ label: idiomas[i], icon: Languages, onSelect: () => aoEscolher(i) }))} />;
}

/** Fontes que a IA consulta ao ajudar neste documento. */
function Fontes({ d, fontes, edita }: { d: Documento; fontes: Fonte[]; edita: boolean }) {
  const [ligadas, setLigadas] = useState(d.fontes);
  const [, rodar] = useAcao();
  const trocar = (id: string, liga: boolean) => {
    const por = (l: boolean) => setLigadas((x) => l ? [...x.filter((y) => y !== id), id] : x.filter((y) => y !== id));
    por(liga);
    rodar(() => ligarFonte(d.id, id, liga), { falhou: () => por(!liga) });
  };
  const mostra = edita ? fontes : fontes.filter((f) => ligadas.includes(f.id));
  if (!mostra.length) return <Notice title="Nenhuma fonte ainda" action={edita && <ButtonLink href="/conhecimento">Ir para Conhecimento</ButtonLink>}>Guarde em Conhecimento os textos, sites e arquivos que a IA deve consultar.</Notice>;
  return <ul className="divide-y">{mostra.map((f) => <li key={f.id}><Switch label={f.nome} hint={f.local.slice(0, 80)} checked={ligadas.includes(f.id)} disabled={!edita} onCheckedChange={(v) => trocar(f.id, v)} /></li>)}</ul>;
}

/** Link público: quem tem o endereço lê a última versão salva. */
function Compartilhar({ d, titulo, texto, mudou, edita }: { d: Documento; titulo: string; texto: string; mudou: boolean; edita: boolean }) {
  const [codigo, setCodigo] = useState(d.codigo);
  const [pendente, rodar] = useAcao();
  const link = codigo && `${location.origin}/compartilhado/${codigo}`;
  return (
    <div className="grid grid-cols-1 gap-4">
      <Switch label="Link público" hint={codigo ? "Qualquer pessoa com o link pode ler. Desligar invalida este link." : "Desligado: só quem está no espaço vê."} checked={!!codigo} disabled={!edita || pendente} onCheckedChange={(v) => rodar(() => compartilharDocumento(d.id, v), { aviso: v ? "Link criado" : "Link desligado", depois: setCodigo })} />
      {link && <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-56"><Input label="Endereço" readOnly value={link} onFocus={(e) => e.target.select()} /></div>
        <IconButton variant="secondary" label="Copiar link" onClick={() => navigator.clipboard.writeText(link).then(() => toast("Link copiado"), () => toast.error("O navegador não deixou copiar."))}><Copy /></IconButton>
        <ButtonLink href={`/compartilhado/${codigo}`} target="_blank"><ExternalLink />Abrir</ButtonLink>
      </div>}
      <div>
        <p className="mb-1.5 font-semibold">Prévia</p>
        {mudou && <p className="mb-2 text-text-muted">Há alterações não salvas. O link mostra a última versão salva.</p>}
        <div tabIndex={0} role="region" aria-label="Prévia do documento" className="max-h-60 overflow-y-auto rounded-md border p-4"><p className="mb-2 font-semibold">{titulo}</p><p className="whitespace-pre-wrap">{texto || "Em branco."}</p></div>
      </div>
    </div>
  );
}

export function Editor({ d, fontes, edita }: { d: Documento; fontes: Fonte[]; edita: boolean }) {
  const [titulo, setTitulo] = useState(d.titulo);
  const [texto, setTexto] = useState(d.texto);
  const [salvo, setSalvo] = useState({ titulo: d.titulo, texto: d.texto, revisao: d.revisao });
  const [ajudando, setAjudando] = useState<AcaoTexto | null>(null);
  const [janela, setJanela] = useState<"fontes" | "link" | null>(null);
  const [ia, setIa] = useState<{ antes: string; depois: string } | null>(null); // para desfazer o texto da IA
  const [versoes, setVersoes] = useState(false);
  const [vista, setVista] = useState(0);
  const [pendente, rodar] = useAcao();
  const area = useRef<HTMLTextAreaElement>(null);
  const mudou = titulo !== salvo.titulo || texto !== salvo.texto;

  // Alguém salvou uma versão mais nova e aqui não há nada por salvar: mostra a nova.
  // Com a IA escrevendo, espera: ela parte do texto antigo, e o conflito precisa aparecer ao salvar.
  if (!mudou && !ajudando && d.revisao > salvo.revisao) { setTitulo(d.titulo); setTexto(d.texto); setSalvo({ titulo: d.titulo, texto: d.texto, revisao: d.revisao }); }

  // Sair sem salvar pergunta antes: ao fechar a aba e ao clicar em um link do app.
  useEffect(() => {
    if (!mudou) return;
    const fechar = (e: BeforeUnloadEvent) => e.preventDefault();
    const clicar = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]");
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.getAttribute("target") === "_blank" || a.getAttribute("href")!.startsWith("#")) return;
      if (!confirm("Há alterações não salvas. Sair mesmo assim?")) { e.preventDefault(); e.stopPropagation(); }
    };
    addEventListener("beforeunload", fechar);
    document.addEventListener("click", clicar, true);
    return () => { removeEventListener("beforeunload", fechar); document.removeEventListener("click", clicar, true); };
  }, [mudou]);

  const salvar = () => rodar(() => salvarDocumento(d.id, { titulo, texto, revisao: salvo.revisao }), { aviso: "Documento salvo", depois: (revisao) => setSalvo({ titulo, texto, revisao }) });

  async function ajudar(acao: AcaoTexto, idioma?: IdiomaTexto) {
    const a = area.current!, [i, f] = a.selectionStart === a.selectionEnd ? [0, texto.length] : [a.selectionStart, a.selectionEnd];
    setAjudando(acao);
    try {
      const r = await fetch("/api/texto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ acao, idioma, documento: d.id, texto: texto.slice(i, f) }) });
      const c = await r.json();
      if (!r.ok) { toast.error(c.erro); return; }
      // A ajuda entra depois do trecho: nada do que foi escrito é apagado.
      const depois = `${texto.slice(0, f).trimEnd()}\n\n${c.texto}${texto.slice(f) ? `\n\n${texto.slice(f).trimStart()}` : ""}`;
      setIa({ antes: texto, depois });
      setTexto(depois);
    } catch { toast.error("Sem conexão. Tente de novo."); } finally { setAjudando(null); }
  }

  const v = d.versoes[vista];
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p role="status" className="mr-auto basis-full text-text-muted sm:basis-auto">{!edita ? "Só leitura" : mudou ? "Alterações não salvas" : "Tudo salvo"}, {contar(texto.split(/\s+/).filter(Boolean).length, "palavra", "palavras")}</p>
        <Button onClick={() => setJanela("fontes")}><BookOpen />Fontes{d.fontes.length > 0 && ` (${d.fontes.length})`}</Button>
        <Button onClick={() => setJanela("link")}><Share2 />Compartilhar</Button>
        <Button onClick={() => { setVista(0); setVersoes(true); }}><History />Versões</Button>
        {edita && <Button variant="primary" loading={pendente} disabled={!mudou || !!ajudando} onClick={salvar}>Salvar</Button>}
      </div>
      <Sheet className="sm:p-10">
        <textarea aria-label="Título do documento" rows={1} value={titulo} readOnly={!edita} maxLength={120} onChange={(e) => setTitulo(e.target.value.replace(/\n/g, " "))} className="wide field-sizing-content mb-4 w-full resize-none rounded-sm bg-transparent text-xl font-semibold" />
        {edita && <div role="group" aria-label={`Ajuda da IA, ${CUSTO_TEXTO} créditos por uso`} className="mb-5 flex flex-wrap items-center gap-2 border-b pb-4">
          {ajudas.map(({ acao, label, icon: I }) => <Button key={acao} size="sm" loading={ajudando === acao} disabled={!!ajudando || !texto.trim()} onClick={() => ajudar(acao)}>{ajudando !== acao && <I />}{label}</Button>)}
          <Traduzir ocupado={ajudando === "traduzir"} parado={!!ajudando || !texto.trim()} aoEscolher={(i) => ajudar("traduzir", i)} />
          {ia && texto === ia.depois && !ajudando && <Button size="sm" variant="ghost" onClick={() => { setTexto(ia.antes); setIa(null); area.current?.focus(); toast("Texto da IA desfeito"); }}><Undo2 />Desfazer</Button>}
          <span className="text-text-muted">{CUSTO_TEXTO} créditos, no trecho marcado ou em tudo</span>
        </div>}
        <textarea ref={area} aria-label="Texto do documento" value={texto} readOnly={!edita || !!ajudando} maxLength={100_000} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "s" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (mudou && !pendente && !ajudando) salvar(); } }} placeholder="Comece a escrever" className="field-sizing-content min-h-[50vh] w-full resize-none rounded-sm bg-transparent text-base outline-offset-8" />
      </Sheet>
      <Modal title="Fontes deste documento" note="A IA consulta as ligadas quando ajuda no texto." open={janela === "fontes"} onOpenChange={(o) => setJanela(o ? "fontes" : null)}><Fontes d={d} fontes={fontes} edita={edita} /></Modal>
      <Modal title="Compartilhar" open={janela === "link"} onOpenChange={(o) => setJanela(o ? "link" : null)}><Compartilhar d={d} titulo={salvo.titulo} texto={salvo.texto} mudou={mudou} edita={edita} /></Modal>
      <Modal title="Versões" note="Cada vez que você salva, guardamos uma." open={versoes} onOpenChange={setVersoes}>
        <div className="grid grid-cols-1 gap-4">
          <ul className="grid max-h-40 gap-1 overflow-y-auto p-1">{d.versoes.map((x, i) => <li key={x.numero}><button type="button" aria-pressed={i === vista} onClick={() => setVista(i)} className={`flex w-full justify-between gap-4 rounded-md px-3 py-2 text-left ${i === vista ? "bg-sunken font-semibold" : "hover:bg-sunken"}`}><span>Versão {x.numero}, de {x.autor}</span><Quando em={x.em} /></button></li>)}</ul>
          {v && <><div tabIndex={0} role="region" aria-label={`Prévia da versão ${v.numero}`} className="max-h-60 overflow-y-auto rounded-md border p-4"><p className="mb-2 font-semibold">{v.titulo}</p><p className="whitespace-pre-wrap">{v.texto || "Em branco."}</p></div>{edita && <Button className="justify-self-end" disabled={!!ajudando || (vista === 0 && !mudou)} onClick={() => { setTitulo(v.titulo); setTexto(v.texto); setVersoes(false); toast("Versão recuperada. Salve para confirmar."); }}>Voltar para esta versão</Button>}</>}
        </div>
      </Modal>
    </div>
  );
}
