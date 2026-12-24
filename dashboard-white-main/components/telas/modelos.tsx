"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Topo } from "@/components/topo";
import { Button, ButtonLink } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Escolha } from "@/components/ui/filtros";
import { Segments } from "@/components/ui/overlay";
import { Notice, Sheet } from "@/components/ui/surface";
import { criarDocumento } from "@/lib/acoes";
import type { Modelo } from "@/lib/data/tipos";
import { contem } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

export function Modelos({ lista, edita }: { lista: Modelo[]; edita: boolean }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<"todos" | Modelo["tipo"]>("todos");
  const [categoria, setCategoria] = useState("");
  const [busca, setBusca] = useState("");
  const [pendente, rodar] = useAcao();
  const categorias = [...new Set(lista.map((m) => m.categoria))].sort();
  const achados = lista.filter((m) => (tipo === "todos" || m.tipo === tipo) && (!categoria || m.categoria === categoria) && contem(`${m.titulo} ${m.descricao} ${m.categoria}`, busca));
  return (
    <>
      <Topo titulo="Modelos" nota="Pontos de partida para não encarar a página em branco." />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Segments label="Filtrar por tipo" value={tipo} onChange={setTipo} items={[{ value: "todos", label: "Todos" }, { value: "projeto", label: "Projetos" }, { value: "documento", label: "Documentos" }]} />
        <div className="flex w-full flex-wrap gap-3 sm:ml-auto sm:w-auto"><Escolha label="Filtrar por categoria" value={categoria} onChange={setCategoria} opcoes={[["", "Todas as categorias"], ...categorias.map((c): [string, string] => [c, c])]} /><SearchInput label="Buscar modelos" className="min-w-40 flex-1 sm:w-52" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
      </div>
      {achados.length === 0 ? <Notice title="Nenhum modelo encontrado" action={<Button onClick={() => { setTipo("todos"); setCategoria(""); setBusca(""); }}>Limpar filtros</Button>}>Tente outra palavra ou outro filtro.</Notice> : (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">{achados.map((m) => (
          <li key={m.id} className="flex"><Sheet className="flex w-full flex-col">
            <p className="text-text-muted">{m.tipo === "projeto" ? "Projeto" : "Documento"}, {m.categoria.toLowerCase()}</p>
            <h2 className="text-base font-semibold">{m.titulo}</h2>
            <p className="mt-1 mb-6 text-text-muted">{m.descricao}</p>
            {!edita ? null : m.tipo === "projeto" ? <ButtonLink href={`/projetos?novo=1&modelo=${m.id}`} className="mt-auto self-start">Usar modelo</ButtonLink> : <Button disabled={pendente} className="mt-auto self-start" onClick={() => rodar(() => criarDocumento(m.id), { depois: (id) => router.push(`/documentos/${id}`) })}>Usar modelo</Button>}
          </Sheet></li>
        ))}</ul>
      )}
    </>
  );
}
