"use client";
import { Plus, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Estampa, semente } from "@/components/estampa";
import { Quando, Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Input, SearchInput, Select, Textarea } from "@/components/ui/field";
import { Escolha, Vista } from "@/components/ui/filtros";
import { Table } from "@/components/ui/list";
import { Modal, Segments } from "@/components/ui/overlay";
import { Badge, Meter, Notice } from "@/components/ui/surface";
import { criarProjeto, editarProjeto } from "@/lib/acoes";
import { nomesStatus, type Modelo, type Projeto, type StatusProjeto } from "@/lib/data/tipos";
import { contar, contem } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

type Item = Projeto & { conversas: number };
export const tomStatus = { ativo: "success", pausado: "warning", concluido: "neutral" } as const;

export function NovoProjeto({ modelos, open, onOpenChange, modelo }: { modelos: Modelo[]; open: boolean; onOpenChange: (o: boolean) => void; modelo?: string }) {
  const router = useRouter();
  const [pendente, rodar] = useAcao();
  return (
    <Modal title="Novo projeto" note="Junta conversas, arquivos e contexto de um mesmo trabalho." open={open} onOpenChange={onOpenChange}>
      <form method="post" className="grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), v = (c: string) => String(f.get(c) ?? "");
        rodar(() => criarProjeto({ nome: v("nome"), sobre: v("sobre"), modelo: v("modelo") }), { aviso: "Projeto criado", depois: (id) => { onOpenChange(false); router.push(`/projetos/${id}`); } });
      }}>
        <Input label="Nome" name="nome" required maxLength={80} placeholder="Ex.: Site da clínica" />
        <Textarea label="Contexto" name="sobre" maxLength={2000} hint="A IA usa este texto em todas as conversas do projeto." />
        <Select label="Ponto de partida" name="modelo" defaultValue={modelo ?? ""}><option value="">Em branco</option>{modelos.filter((m) => m.tipo === "projeto").map((m) => <option key={m.id} value={m.id}>{m.titulo}</option>)}</Select>
        <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Criar projeto</Button>
      </form>
    </Modal>
  );
}

export function Projetos({ lista, modelos, novo, modelo, edita }: { edita: boolean; lista: Item[]; modelos: Modelo[]; novo: boolean; modelo?: string }) {
  const [aberto, setAberto] = useState(novo && edita);
  // O Next guarda a tela ao sair dela: voltar por "Novo projeto" abre a janela de novo.
  useEffect(() => { if (novo && edita) queueMicrotask(() => { if (location.search.includes("novo=1")) setAberto(true); }); }, [novo, edita]);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "favoritos" | "arquivados" | StatusProjeto>("todos");
  const [ordem, setOrdem] = useState("recente");
  const [grade, setGrade] = useState(true);
  const [, rodar] = useAcao();
  // Tira o ?novo=1 do endereço, para a janela não reabrir ao voltar.
  const mudar = (o: boolean) => { setAberto(o); if (!o && novo) history.replaceState(null, "", "/projetos"); };

  const arquivados = lista.filter((p) => p.arquivado).length, abertos = lista.length - arquivados;
  const achados = lista.filter((p) => contem(`${p.nome} ${p.sobre}`, busca) && p.arquivado === (filtro === "arquivados") && (filtro === "arquivados" || filtro === "todos" || (filtro === "favoritos" ? p.favorito : p.status === filtro)))
    .sort((a, b) => (ordem === "nome" ? a.nome.localeCompare(b.nome, "pt-BR") : ordem === "progresso" ? b.progresso - a.progresso : b.em - a.em));
  const estrela = (p: Item) => <IconButton size="sm" variant="secondary" aria-pressed={p.favorito} label={p.favorito ? `Tirar ${p.nome} dos favoritos` : `Favoritar ${p.nome}`} onClick={() => rodar(() => editarProjeto(p.id, { favorito: !p.favorito }))}><Star fill={p.favorito ? "currentColor" : "none"} /></IconButton>;

  return (
    <>
      <Topo titulo="Projetos" nota={lista.length ? contar(abertos, "projeto", "projetos") + (arquivados ? `, ${contar(arquivados, "arquivado", "arquivados")}` : "") : undefined}>{edita && <Button variant="primary" onClick={() => setAberto(true)}><Plus />Novo projeto</Button>}</Topo>
      {lista.length === 0 ? <Notice title="Crie seu primeiro projeto" action={edita && <Button onClick={() => setAberto(true)}>Novo projeto</Button>}>Um projeto guarda o contexto, para você não explicar tudo de novo a cada conversa.</Notice> : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <Segments label="Filtrar" value={filtro} onChange={setFiltro} items={[{ value: "todos", label: "Todos" }, { value: "favoritos", label: "Favoritos" }, { value: "ativo", label: "Ativos" }, { value: "pausado", label: "Pausados" }, { value: "concluido", label: "Concluídos" }, ...(arquivados || filtro === "arquivados" ? [{ value: "arquivados" as const, label: "Arquivados" }] : [])]} />
            <div className="flex w-full gap-3 sm:ml-auto sm:w-auto">
              <SearchInput label="Buscar projetos" className="min-w-0 flex-1 sm:w-52" value={busca} onChange={(e) => setBusca(e.target.value)} />
              <Escolha label="Ordenar por" value={ordem} onChange={setOrdem} opcoes={[["recente", "Recentes"], ["nome", "Nome"], ["progresso", "Progresso"]]} />
              <Vista grade={grade} onChange={setGrade} />
            </div>
          </div>
          {achados.length === 0 ? <Notice title={!busca && filtro === "todos" ? "Todos os projetos estão arquivados" : "Nenhum projeto encontrado"} action={!busca && filtro === "todos" ? <Button onClick={() => setFiltro("arquivados")}>Ver arquivados</Button> : <Button onClick={() => { setBusca(""); setFiltro("todos"); }}>Limpar filtros</Button>}>{!busca && filtro === "todos" ? "Desarquive um ou comece outro." : "Tente outra palavra ou outro filtro."}</Notice> : grade ? (
            <ul className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">{achados.map((p, i) => (
              <li key={p.id} className="relative">
                <Link href={`/projetos/${p.id}`} className="group flex h-full flex-col transition hover:-translate-y-1">
                  <span className={`block rounded-lg p-2 ${i ? "vidro" : "preto"}`}><span className="block overflow-hidden rounded-[18px]"><Estampa semente={semente(p.id)} proporcao="16:9" className="h-44 w-full transition-transform duration-500 group-hover:scale-105" /></span></span>
                  <span className="flex flex-1 flex-col px-2 pt-4">
                    <span className="text-base font-semibold wrap-anywhere">{p.nome}</span>
                    <span className="mt-1 mb-5 line-clamp-2 text-text-muted">{p.sobre || "Sem contexto ainda."}</span>
                    <span className="mt-auto mb-2 flex items-center justify-between gap-3"><Badge tone={tomStatus[p.status]}>{nomesStatus[p.status]}</Badge><span className="text-text-muted">{contar(p.conversas, "conversa", "conversas")}</span></span>
                    <Meter label="Progresso" value={p.progresso} max={100} text={`${p.progresso}%`} />
                  </span>
                </Link>
                <div className="absolute top-5 right-5">{estrela(p)}</div>
              </li>
            ))}</ul>
          ) : (
            <div className="vidro rounded-lg p-5"><Table caption="Projetos" rows={achados} rowKey={(p) => p.id} columns={[
              { key: "n", title: "Projeto", cell: (p) => <Link href={`/projetos/${p.id}`} className="font-semibold hover:underline">{p.nome}</Link> },
              { key: "s", title: "Situação", cell: (p) => <Badge tone={tomStatus[p.status]}>{nomesStatus[p.status]}</Badge> },
              { key: "p", title: "Progresso", end: true, cell: (p) => `${p.progresso}%` }, { key: "c", title: "Conversas", end: true, cell: (p) => p.conversas },
              { key: "e", title: "Mexido", end: true, cell: (p) => <Quando em={p.em} /> }, { key: "f", title: "Favorito", end: true, cell: estrela },
            ]} /></div>
          )}
        </>
      )}
      <NovoProjeto modelos={modelos} modelo={modelo} open={aberto} onOpenChange={mudar} />
    </>
  );
}
