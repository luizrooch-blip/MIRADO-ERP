"use client";
import { ArrowUp, FileText, Image as ImageIcon, Link2, Paperclip, Square, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, IconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Menu, Modal } from "@/components/ui/overlay";
import { ACEITOS, enviarArquivos } from "@/lib/enviar";
import { custoIA, nomesIA, type Anexo, type ModeloIA } from "@/lib/data/tipos";

const icones = { arquivo: FileText, imagem: ImageIcon, link: Link2 };
export function Anexos({ lista, aoTirar }: { lista: Anexo[]; aoTirar?: (i: number) => void }) {
  return <ul className="flex flex-wrap gap-2">{lista.map((a, i) => { const I = icones[a.tipo]; return <li key={`${a.nome}-${i}`} className="flex max-w-full items-center gap-2 rounded-sm bg-sunken px-2 py-1 text-xs font-medium text-text"><I aria-hidden className="size-3.5 shrink-0" /><span className="truncate">{a.nome}</span>{aoTirar && <button type="button" aria-label={`Tirar ${a.nome}`} onClick={() => aoTirar(i)}><X className="size-3.5" /></button>}</li>; })}</ul>;
}

/** Caixa de mensagem: texto, anexos e escolha da IA. */
/** Com `rascunho`, quem usa a caixa guarda o texto e o limpa quando a mensagem chegar. */
export function Caixa({ rascunho, sugestoes = [], modelo: modeloInicial = "equilibrado", ocupada, aoEnviar, aoParar }: { rascunho?: [string, (t: string) => void]; sugestoes?: string[]; modelo?: ModeloIA; ocupada: boolean; aoEnviar: (e: { texto: string; modelo: ModeloIA; anexos: Anexo[] }) => void; aoParar?: () => void }) {
  const proprio = useState(""), [texto, setTexto] = rascunho ?? proprio;
  const [modelo, setModelo] = useState(modeloInicial);
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [link, setLink] = useState(false);
  const [enviando, subir] = useTransition();
  const arquivo = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  function enviar() {
    if (!texto.trim() || ocupada || enviando) return;
    aoEnviar({ texto: texto.trim(), modelo, anexos });
    if (rascunho) return;
    setTexto("");
    setAnexos([]);
  }
  const juntar = (novos: Anexo[]) => { if (anexos.length + novos.length > 5) toast("Use até 5 anexos por mensagem."); setAnexos((a) => [...a, ...novos].slice(0, 5)); };

  return (
    <div>
      {/* Só preenche a caixa: quem decide gastar créditos é a pessoa, ao enviar. */}
      {sugestoes.length > 0 && !texto && <ul aria-label="Sugestões para continuar" className="-mx-1 mb-3 flex gap-2 overflow-x-auto p-1">{sugestoes.map((s) => <li key={s} className="shrink-0"><button type="button" onClick={() => { setTexto(s); area.current?.focus(); }} className="raised h-9 rounded-pill px-4 font-medium transition">{s}</button></li>)}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="rounded-lg border border-border-input bg-surface p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
        {anexos.length > 0 && <div className="mb-2"><Anexos lista={anexos} aoTirar={(i) => setAnexos(anexos.filter((_, j) => j !== i))} /></div>}
        <textarea ref={area} aria-label="Mensagem" placeholder="Escreva sua mensagem" value={texto} rows={2} maxLength={8000} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(); } }} className="field-sizing-content block max-h-52 w-full resize-none bg-transparent px-1 text-base outline-none placeholder:text-text-muted" />
        <div className="mt-2 flex items-center gap-2">
          <Menu trigger={<IconButton size="sm" label="Anexar"><Paperclip /></IconButton>} items={[{ label: "Arquivo ou imagem", icon: FileText, onSelect: () => arquivo.current?.click() }, { label: "Link", icon: Link2, onSelect: () => setLink(true) }]} />
          <input ref={arquivo} type="file" multiple hidden accept={ACEITOS} onChange={(e) => {
            const todos = [...(e.target.files ?? [])].slice(0, 5);
            if (todos.length) subir(async () => { try { juntar(await enviarArquivos(todos)); } catch (erro) { toast.error(erro instanceof Error ? erro.message : "Não deu certo. Tente de novo."); } });
            e.target.value = "";
          }} />
          <select aria-label="Qual IA usar" value={modelo} onChange={(e) => setModelo(e.target.value as ModeloIA)} className="h-8 rounded-sm bg-transparent px-1 text-base font-medium hover:bg-sunken sm:text-sm">
            {(Object.keys(nomesIA) as ModeloIA[]).map((m) => <option key={m} value={m}>{nomesIA[m]}, {custoIA[m]} créditos</option>)}
          </select>
          {ocupada && aoParar ? <IconButton label="Parar resposta" variant="primary" size="sm" className="ml-auto" onClick={aoParar}><Square /></IconButton> : <IconButton type="submit" label="Enviar mensagem" variant="primary" size="sm" className="ml-auto" disabled={!texto.trim() || ocupada || enviando}><ArrowUp /></IconButton>}
        </div>
      </form>
      <p role="status" className="mt-2 text-center text-xs text-text-muted">{enviando ? "Enviando o anexo" : "A IA pode errar. Confira o que for importante."}</p>
      <Modal title="Anexar link" open={link} onOpenChange={setLink}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); juntar([{ tipo: "link", nome: String(new FormData(e.currentTarget).get("url")) }]); setLink(false); }}>
          <Input label="Endereço" name="url" type="url" required maxLength={300} placeholder="https://" />
          <Button type="submit" variant="primary" className="justify-self-end">Anexar</Button>
        </form>
      </Modal>
    </div>
  );
}
