"use client";
import { Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { Convidar, papeis, semLugar } from "@/components/telas/convidar";
import { Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/field";
import { Table } from "@/components/ui/list";
import { Confirm, Segments, useModal } from "@/components/ui/overlay";
import { Avatar, Badge, Notice, Sheet } from "@/components/ui/surface";
import { mudarPapel, removerPessoa } from "@/lib/acoes";
import { nomesPapel, type Papel, type Pessoa } from "@/lib/data/tipos";
import { contem, numero } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

const explica: Record<Papel, string> = { admin: "Cuida da equipe, do plano e da cobrança.", membro: "Cria e edita projetos, arquivos e conversas.", leitor: "Vê tudo, sem mudar nada." };

export function Equipe({ lista, lugares, admin }: { lista: Pessoa[]; lugares: number; admin: boolean }) {
  const modal = useModal();
  const [excluir, setExcluir] = useState<Pessoa | null>(null);
  const [pendente, rodar] = useAcao();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "convidadas" | Papel>("todos");
  const aviso = semLugar(lista.length, lugares);
  const achadas = lista.filter((p) => contem(`${p.nome} ${p.email}`, busca) && (filtro === "todos" || (filtro === "convidadas" ? p.status === "convidada" : p.papel === filtro && p.status === "ativa")));
  return (
    <>
      <Topo titulo="Equipe" nota={`${lista.length} de ${lugares} ${lugares === 1 ? "lugar ocupado" : "lugares ocupados"}.${admin && aviso ? ` ${aviso}` : ""}`}>{admin && <Button variant="primary" disabled={!!aviso} onClick={modal.abrir}><UserPlus />Convidar pessoa</Button>}</Topo>
      <Sheet className="mb-6">
        {lista.length > 1 && <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segments label="Filtrar" value={filtro} onChange={setFiltro} items={[{ value: "todos", label: "Todos" }, ...papeis.map((p) => ({ value: p, label: nomesPapel[p] })), ...(lista.some((p) => p.status === "convidada") ? [{ value: "convidadas" as const, label: "Convites" }] : [])]} />
          <SearchInput label="Buscar pessoas" className="w-full sm:ml-auto sm:w-52" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>}
        {achadas.length === 0 ? <Notice title="Ninguém encontrado" action={<Button onClick={() => { setBusca(""); setFiltro("todos"); }}>Limpar filtros</Button>}>Tente outro nome ou outro filtro.</Notice> : <Table caption="Equipe" rows={achadas} rowKey={(p) => p.id} columns={[
        { key: "n", title: "Pessoa", cell: (p) => <span className="flex items-center gap-3"><Avatar name={p.nome} foto={p.foto} /><span><span className="block font-semibold">{p.nome}</span><span className="block text-text-muted">{p.email}</span></span></span> },
        { key: "s", title: "Situação", cell: (p) => <Badge tone={p.status === "ativa" ? "success" : "neutral"}>{p.status === "ativa" ? "No espaço" : "Convite enviado"}</Badge> },
        { key: "p", title: "Papel", cell: (p) => !admin ? nomesPapel[p.papel] : <select aria-label={`Papel de ${p.nome}`} value={p.papel} disabled={pendente} onChange={(e) => { const papel = e.target.value; rodar(() => mudarPapel(p.id, papel), { aviso: "Papel alterado" }); }} className="h-9 rounded-md border border-border-input bg-surface px-2 text-base sm:text-sm">{papeis.map((x) => <option key={x} value={x}>{nomesPapel[x]}</option>)}</select> },
        { key: "c", title: "Créditos usados", end: true, cell: (p) => numero(p.creditos) },
        { key: "r", title: <span className="sr-only">Ações</span>, end: true, cell: (p) => (admin || p.eu) && <IconButton size="sm" label={p.eu ? "Sair deste espaço" : `Remover ${p.nome}`} onClick={() => setExcluir(p)}><Trash2 /></IconButton> },
      ]} />}
      </Sheet>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">{papeis.map((p) => <div key={p}><dt className="font-semibold">{nomesPapel[p]}</dt><dd className="text-text-muted">{explica[p]}</dd></div>)}</dl>
      <Convidar open={modal.open} onOpenChange={modal.onOpenChange} />
      <Confirm open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} title={excluir?.eu ? "Sair deste espaço?" : `Remover ${excluir?.nome ?? ""}?`} note={excluir?.eu ? "Para voltar, você vai precisar de um convite." : "A pessoa perde o acesso ao espaço. O que ela criou continua aqui."} action={excluir?.eu ? "Sair" : "Remover"} onConfirm={() => { const alvo = excluir!.id; rodar(() => removerPessoa(alvo), { aviso: excluir!.eu ? "Você saiu do espaço" : "Pessoa removida" }); }} />
    </>
  );
}
