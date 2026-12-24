"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Caixa } from "@/components/conversa/caixa";
import { Notice } from "@/components/ui/surface";
import { criarConversa } from "@/lib/acoes";
import { useAcao } from "@/lib/usar-acao";

const ideias = ["Sugira cinco nomes para um produto novo", "Escreva um e-mail pedindo um orçamento", "Resuma as decisões desta reunião:", "Monte um plano de estudos para um mês"];

export function NovaConversa({ projeto, edita }: { projeto?: { id: string; nome: string }; edita: boolean }) {
  const router = useRouter();
  const [pendente, rodar] = useAcao();
  const [texto, setTexto] = useState(""), [vez, setVez] = useState(0);
  if (!edita) return <div className="m-auto w-full max-w-2xl"><Notice title="Você só pode ler neste espaço">Para conversar com a IA, peça a quem administra para mudar seu papel.</Notice></div>;
  return (
    <div className="m-auto w-full max-w-2xl">
      <h1 className="wide text-center text-xl font-semibold sm:text-display">{projeto ? `Nova conversa em ${projeto.nome}` : "O que vamos criar?"}</h1>
      <p className="mt-2 mb-7 text-center text-text-muted">{projeto ? "A IA usa o contexto e as fontes deste projeto." : "Peça um texto, uma ideia, um resumo ou um plano."}</p>
      <Caixa key={vez} rascunho={[texto, setTexto]} ocupada={pendente} aoEnviar={(e) => rodar(() => criarConversa({ ...e, projetoId: projeto?.id }), { depois: (id) => { setTexto(""); setVez(vez + 1); router.push(`/conversas/${id}`); } })} />
      <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">{ideias.map((i) => <li key={i}><button type="button" onClick={() => setTexto(texto.trim() ? `${texto.trimEnd()}\n${i}` : i)} className="raised h-full w-full rounded-md px-4 py-3 text-left font-medium transition">{i}</button></li>)}</ul>
    </div>
  );
}
