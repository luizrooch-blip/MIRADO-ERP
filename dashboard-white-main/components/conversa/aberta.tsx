"use client";
import { Copy, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Anexos, Caixa } from "@/components/conversa/caixa";
import { Button, IconButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/surface";
import type { Anexo, Conversa, Mensagem, ModeloIA } from "@/lib/data/tipos";

const sugestoes = ["Deixe mais curto", "Dê um exemplo prático", "Transforme em uma lista", "O que faço primeiro?"];
// Evita pedir duas vezes a resposta da mesma mensagem, mesmo se a tela montar de novo.
const pedidas = new Set<string>();

export function ConversaAberta({ conversa }: { conversa: Conversa & { projeto?: string; recente: boolean } }) {
  const router = useRouter();
  const [locais, setLocais] = useState<Mensagem[]>([]);
  const [escondidas, setEscondidas] = useState<string[]>([]);
  const [escrevendo, setEscrevendo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const modelo = useRef<ModeloIA>(undefined); // o da última mensagem enviada, para tentar de novo
  const controle = useRef<AbortController>(null);
  const fim = useRef<HTMLDivElement>(null);

  const doServidor = new Set(conversa.mensagens.map((m) => m.id));
  const lista = [...conversa.mensagens, ...locais.filter((m) => !doServidor.has(m.id))].filter((m) => !escondidas.includes(m.id));
  const ultima = lista.at(-1);

  const pedir = useCallback(async (extra: { mensagemId?: string; texto?: string; anexos?: Anexo[]; modelo?: ModeloIA }) => {
    const respostaId = crypto.randomUUID();
    const c = new AbortController();
    controle.current = c;
    setErro(null);
    setEscrevendo(respostaId);
    let texto = "";
    const por = (interrompida?: boolean) => setLocais((l) => [...l.filter((m) => m.id !== respostaId), { id: respostaId, autor: "ia", texto, em: Date.now(), interrompida }]);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ conversa: conversa.id, respostaId, ...extra }), signal: c.signal });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.erro ?? "A resposta não chegou. Tente de novo.");
      const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) { const { done, value } = await leitor.read(); if (done) break; texto += value; por(); }
    } catch (e) {
      if (!texto) setEscondidas([]); // nada novo chegou: a resposta antiga volta
      if (c.signal.aborted) { if (texto) por(true); }
      else setErro(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem conexão. Tente de novo.");
    } finally {
      setEscrevendo(null);
      router.refresh();
    }
  }, [conversa.id, router]);

  // Conversa recém-criada: a primeira pergunta já está guardada, falta a resposta.
  const primeira = conversa.mensagens.length === 1 ? conversa.mensagens[0] : null;
  const primeiraId = primeira && conversa.minha && conversa.recente ? primeira.id : null;
  useEffect(() => {
    if (!primeiraId || pedidas.has(primeiraId)) return;
    pedidas.add(primeiraId);
    queueMicrotask(() => pedir({}));
  }, [primeiraId, pedir]);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [lista.length, ultima?.texto]);

  function enviar(e: { texto: string; modelo: ModeloIA; anexos: Anexo[] }) {
    const mensagemId = crypto.randomUUID();
    modelo.current = e.modelo;
    setLocais((l) => [...l, { id: mensagemId, autor: "pessoa", texto: e.texto, anexos: e.anexos, em: Date.now() }]);
    pedir({ mensagemId, ...e });
  }
  function refazer() {
    if (ultima?.autor === "ia") setEscondidas((l) => [...l, ultima.id]);
    const pergunta = lista.findLast((m) => m.autor === "pessoa");
    // Se a pergunta não chegou ao servidor, vai junto de novo.
    pedir(pergunta && !doServidor.has(pergunta.id) ? { mensagemId: pergunta.id, texto: pergunta.texto, anexos: pergunta.anexos, modelo: modelo.current } : { modelo: modelo.current });
  }
  const semResposta = !escrevendo && !erro && ultima?.autor === "pessoa" && !primeiraId && conversa.minha;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <header className="mb-6 border-b pb-4">
        <h1 className="wide text-lg font-semibold wrap-anywhere">{conversa.titulo}</h1>
        {conversa.projeto && <Link href={`/projetos/${conversa.projetoId}`} className="text-text-muted underline underline-offset-4">{conversa.projeto}</Link>}
      </header>
      <ol className="grid grid-cols-1 flex-1 content-start gap-6" aria-label="Mensagens">
        {lista.map((m) => (
          <li key={m.id} className={m.autor === "pessoa" ? "ml-auto max-w-[85%]" : ""}>
            <span className="sr-only">{m.autor === "pessoa" ? "Você:" : "IA:"}</span>
            <div className={m.autor === "pessoa" ? "rounded-lg bg-inverse px-4 py-3 text-base text-on-inverse" : "text-base"}>
              {!!m.anexos?.length && <div className="mb-2"><Anexos lista={m.anexos} /></div>}
              <p className="wrap-anywhere whitespace-pre-wrap">{m.texto}</p>
            </div>
            {m.autor === "ia" && m.id !== escrevendo && (
              <div className="mt-2 -ml-2 flex items-center gap-1 text-text-muted">
                <IconButton size="sm" label="Copiar resposta" onClick={() => navigator.clipboard.writeText(m.texto).then(() => toast("Resposta copiada"), () => toast.error("O navegador não deixou copiar."))}><Copy /></IconButton>
                {m === ultima && !escrevendo && conversa.minha && <IconButton size="sm" label="Refazer resposta" onClick={refazer}><RotateCcw /></IconButton>}
                {m.interrompida && <span>Resposta interrompida</span>}
              </div>
            )}
          </li>
        ))}
        {escrevendo && ultima?.id !== escrevendo && <li role="status" className="animate-[breathe_1.6s_ease-in-out_infinite] text-text-muted">Pensando</li>}
      </ol>
      {(erro || semResposta) && <div className="mt-6"><Notice tone="error" title="Sem resposta" action={erro?.includes("créditos") ? <Link href="/cobranca" className="font-semibold underline underline-offset-4">Ir para Cobrança</Link> : <Button onClick={refazer}>Tentar de novo</Button>}>{erro ?? "A resposta desta mensagem não chegou."}</Notice></div>}
      <div className="embacado embacado-cima sticky bottom-0 z-10 -mx-4 mt-6 -mb-6 px-4 pt-6 pb-4 sm:-mb-8 lg:-mb-6">{!conversa.minha ? <p className="text-center text-text-muted">Só quem começou esta conversa pode continuar nela.</p> : <Caixa sugestoes={ultima?.autor === "ia" && !escrevendo && !erro ? sugestoes : []} modelo={conversa.modelo} ocupada={!!escrevendo} aoEnviar={enviar} aoParar={() => controle.current?.abort()} />}</div>
      <div ref={fim} />
    </div>
  );
}
