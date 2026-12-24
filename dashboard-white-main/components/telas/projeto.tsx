"use client";
import { Archive, ArchiveRestore, BookOpen, FileText, MessageSquare, Plus, Star, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Estampa, semente } from "@/components/estampa";
import { Quando, Topo } from "@/components/topo";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/field";
import { ListRow } from "@/components/ui/list";
import { Confirm, Tabs, useModal } from "@/components/ui/overlay";
import { Avatar, Badge, Meter, Notice, Sheet } from "@/components/ui/surface";
import { Convidar, semLugar } from "@/components/telas/convidar";
import { tomStatus } from "@/components/telas/projetos";
import { editarProjeto, excluirProjeto } from "@/lib/acoes";
import { nomesPapel, nomesStatus, type Arquivo, type Fonte, type Imagem, type Pessoa, type Projeto, type ResumoConversa, type StatusProjeto } from "@/lib/data/tipos";
import { tamanho } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

export function ProjetoAberto({ p, edita }: { edita: boolean; p: Projeto & { conversas: ResumoConversa[]; arquivos: Arquivo[]; fontes: Fonte[]; imagens: Imagem[]; pessoas: Pessoa[]; lugares: number; admin: boolean } }) {
  const router = useRouter();
  const [pendente, rodar] = useAcao();
  const [excluir, setExcluir] = useState(false);
  const convite = useModal(), cheio = semLugar(p.pessoas.length, p.lugares);
  const arquivar = () => rodar(() => editarProjeto(p.id, { arquivado: !p.arquivado }), { aviso: p.arquivado ? "Projeto desarquivado" : "Projeto arquivado" });
  return (
    <>
      <Estampa semente={semente(p.id)} proporcao="16:9" className="mb-6 h-36 w-full rounded-lg" />
      <Topo titulo={p.nome} nota={p.sobre}>
        <IconButton variant="secondary" aria-pressed={p.favorito} label={p.favorito ? "Tirar dos favoritos" : "Favoritar"} onClick={() => rodar(() => editarProjeto(p.id, { favorito: !p.favorito }))}><Star fill={p.favorito ? "currentColor" : "none"} /></IconButton>
        {edita && (p.arquivado ? <Button variant="primary" loading={pendente} onClick={arquivar}><ArchiveRestore />Desarquivar</Button> : <ButtonLink href={`/conversas?projeto=${p.id}`} variant="primary"><Plus />Nova conversa</ButtonLink>)}
      </Topo>
      <div className="mb-6 flex flex-wrap items-center gap-3">{p.arquivado && <Badge>Arquivado</Badge>}<Badge tone={tomStatus[p.status]}>{nomesStatus[p.status]}</Badge><div className="w-40"><Meter label="Progresso" value={p.progresso} max={100} text={`${p.progresso}%`} /></div><span className="text-text-muted">{p.progresso}% pronto</span></div>
      <Sheet>
        <Tabs label="Partes do projeto" items={[
          { value: "conversas", label: `Conversas (${p.conversas.length})`, content: p.conversas.length ? <div className="grid grid-cols-1 gap-2.5">{p.conversas.map((c) => <ListRow key={c.id} href={`/conversas/${c.id}`} icon={MessageSquare} title={c.titulo} meta={<Quando em={c.em} />} />)}</div> : <Notice title="Nenhuma conversa ainda" action={edita && !p.arquivado && <ButtonLink href={`/conversas?projeto=${p.id}`}>Nova conversa</ButtonLink>}>A IA já começa sabendo o contexto deste projeto.</Notice> },
          { value: "arquivos", label: `Arquivos (${p.arquivos.length})`, content: p.arquivos.length ? <div className="grid grid-cols-1 gap-2.5">{p.arquivos.map((a) => <ListRow key={a.id} href={a.tipo === "documento" ? `/documentos/${a.id}` : `/arquivos?projeto=${p.id}`} icon={FileText} title={a.nome} note={tamanho(a.tamanho)} meta={<Quando em={a.em} />} />)}</div> : <Notice title="Nenhum arquivo ainda" action={edita && !p.arquivado && <ButtonLink href={`/arquivos?projeto=${p.id}`}>Enviar arquivo</ButtonLink>}>O que você enviar aqui fica junto do projeto.</Notice> },
          { value: "fontes", label: `Conhecimento (${p.fontes.length})`, content: p.fontes.length ? <div className="grid grid-cols-1 gap-2.5">{p.fontes.map((f) => <ListRow key={f.id} href="/conhecimento" icon={BookOpen} title={f.nome} note={f.local} meta={<Quando em={f.em} />} />)}</div> : <Notice title="Nenhuma fonte ainda" action={edita && <ButtonLink href="/conhecimento">Adicionar fonte</ButtonLink>}>Fontes são textos, sites e arquivos que a IA consulta antes de responder.</Notice> },
          { value: "pessoas", label: `Pessoas (${p.pessoas.length})`, content: (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><p className="text-text-muted">Todo mundo do espaço vê este projeto.{p.admin && cheio ? ` ${cheio}` : ""}</p>{p.admin && <Button size="sm" disabled={!!cheio} onClick={convite.abrir}><UserPlus />Convidar pessoa</Button>}</div>
              <ul className="divide-y">{p.pessoas.map((x) => <li key={x.id} className="flex items-center gap-3 py-3"><Avatar name={x.nome} foto={x.foto} /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{x.nome}</span><span className="block truncate text-text-muted">{x.email}</span></span><span className="text-text-muted">{x.status === "ativa" ? nomesPapel[x.papel] : "Convite enviado"}</span></li>)}</ul>
            </>
          ) },
          ...(!edita ? [] : [{ value: "config", label: "Configurações", content: (
            <form method="post" className="grid max-w-lg gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), v = (c: string) => String(f.get(c) ?? ""); rodar(() => editarProjeto(p.id, { nome: v("nome"), sobre: v("sobre"), status: v("status") as StatusProjeto, progresso: Number(v("progresso")) }), { aviso: "Alterações salvas" }); }}>
              <Input label="Nome" name="nome" required maxLength={80} defaultValue={p.nome} />
              <Textarea label="Contexto" name="sobre" rows={4} maxLength={2000} defaultValue={p.sobre} hint="A IA usa este texto em todas as conversas do projeto." />
              <div className="grid grid-cols-2 gap-4"><Select label="Situação" name="status" defaultValue={p.status}>{(Object.keys(nomesStatus) as StatusProjeto[]).map((s) => <option key={s} value={s}>{nomesStatus[s]}</option>)}</Select><Input label="Progresso (%)" name="progresso" type="number" required min={0} max={100} defaultValue={p.progresso} /></div>
              <div className="flex flex-wrap justify-between gap-3"><div className="-ml-4 flex flex-wrap"><Button variant="ghost" onClick={arquivar} disabled={pendente}>{p.arquivado ? <><ArchiveRestore />Desarquivar</> : <><Archive />Arquivar projeto</>}</Button><Button variant="ghost" className="text-danger" onClick={() => setExcluir(true)}><Trash2 />Excluir projeto</Button></div><Button type="submit" variant="primary" loading={pendente}>Salvar alterações</Button></div>
            </form>
          ) }]),
        ]} />
      </Sheet>
      <Convidar open={convite.open} onOpenChange={convite.onOpenChange} />
      <Confirm open={excluir} onOpenChange={setExcluir} title="Excluir este projeto?" note="As conversas e os arquivos continuam guardados, sem projeto. O contexto será apagado." action="Excluir projeto" onConfirm={() => rodar(() => excluirProjeto(p.id), { aviso: "Projeto excluído", depois: () => { router.push("/projetos"); router.refresh(); } })} />
    </>
  );
}
