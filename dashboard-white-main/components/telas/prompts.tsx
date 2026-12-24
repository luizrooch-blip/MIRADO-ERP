"use client";
import { Ellipsis, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Topo } from "@/components/topo";
import { Button, IconButton } from "@/components/ui/button";
import { Input, SearchInput, Textarea } from "@/components/ui/field";
import { Confirm, Menu, Modal, Segments } from "@/components/ui/overlay";
import { Notice, Sheet } from "@/components/ui/surface";
import { criarConversa, excluirPrompt, favoritarPrompt, salvarPrompt, usarPrompt } from "@/lib/acoes";
import type { Prompt } from "@/lib/data/tipos";
import { contar, contem } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

const CAMPO = /\{\{\s*([^{}\s](?:[^{}]*[^{}\s])?)\s*\}\}/g;
const variaveis = (t: string) => [...new Set([...t.matchAll(CAMPO)].map((m) => m[1]))];
const preencher = (t: string, v: (n: string) => string) => t.replace(CAMPO, (_, n) => v(n));

export function Prompts({ lista, edita }: { lista: Prompt[]; edita: boolean }) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<string>("Todos");
  const [editar, setEditar] = useState<Prompt | "novo" | null>(null);
  const [usar, setUsar] = useState<Prompt | null>(null);
  const [excluir, setExcluir] = useState<Prompt | null>(null);
  const [pendente, rodar] = useAcao();
  const categorias = [...new Set(lista.map((p) => p.categoria))];
  const achados = lista.filter((p) => (filtro === "Todos" || (filtro === "Favoritos" ? p.favorito : p.categoria === filtro)) && contem(`${p.titulo} ${p.texto}`, busca));
  const base = editar === "novo" ? undefined : editar ?? undefined;

  return (
    <>
      <Topo titulo="Prompts" nota="Pedidos prontos. O que estiver entre chaves duplas vira um campo para preencher.">{edita && <Button variant="primary" onClick={() => setEditar("novo")}><Plus />Novo prompt</Button>}</Topo>
      {lista.length === 0 ? <Notice title="Salve seu primeiro prompt" action={edita && <Button onClick={() => setEditar("novo")}>Novo prompt</Button>}>Guarde aqui os pedidos que você repete toda semana.</Notice> : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3"><Segments label="Filtrar" value={filtro} onChange={setFiltro} items={["Todos", "Favoritos", ...categorias.filter((c) => !["Todos", "Favoritos"].includes(c))].map((v) => ({ value: v, label: v }))} /><SearchInput label="Buscar prompts" className="w-full sm:ml-auto sm:w-52" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
          {achados.length === 0 ? <Notice title="Nenhum prompt encontrado">Tente outra palavra ou outro filtro.</Notice> : (
            <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">{achados.map((p) => (
              <li key={p.id} className="flex"><Sheet className="flex w-full flex-col">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-base font-semibold wrap-anywhere">{p.titulo}</h2><p className="text-text-muted">{p.categoria}, {contar(p.usos, "uso", "usos")}</p></div>
                  <span className="-mt-1 -mr-2 flex"><IconButton size="sm" aria-pressed={p.favorito} label={p.favorito ? `Tirar ${p.titulo} dos favoritos` : `Favoritar ${p.titulo}`} onClick={() => rodar(() => favoritarPrompt(p.id))}><Star fill={p.favorito ? "currentColor" : "none"} /></IconButton>{edita && <Menu trigger={<IconButton size="sm" label={`Opções de ${p.titulo}`}><Ellipsis /></IconButton>} items={[{ label: "Editar", icon: Pencil, onSelect: () => setEditar(p) }, { label: "Excluir", icon: Trash2, danger: true, onSelect: () => setExcluir(p) }]} />}</span>
                </div>
                <p className="my-4 line-clamp-4 wrap-anywhere whitespace-pre-wrap">{p.texto.split(/(\{\{[^{}]+\}\})/).map((t, i) => t.startsWith("{{") ? <mark key={i} className="rounded-sm bg-sunken px-1 font-semibold text-text">{t.slice(2, -2).trim()}</mark> : t)}</p>
                {edita && <Button className="mt-auto self-start" onClick={() => setUsar(p)}>Usar prompt</Button>}
              </Sheet></li>
            ))}</ul>
          )}
        </>
      )}
      <Modal title={usar?.titulo ?? "Usar prompt"} open={!!usar} onOpenChange={(o) => !o && setUsar(null)}>
        {usar && (
          <form method="post" className="grid gap-4" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget), texto = preencher(usar.texto, (n) => String(f.get(n) ?? ""));
            rodar(async () => { const r = await criarConversa({ texto, modelo: "equilibrado" }); if (r.ok) await usarPrompt(usar.id); return r; }, { depois: (id) => { setUsar(null); router.push(`/conversas/${id}`); } });
          }}>
            {variaveis(usar.texto).map((n) => <Input key={n} label={n[0].toUpperCase() + n.slice(1)} name={n} required maxLength={500} />)}
            <p className="rounded-md bg-sunken p-4 whitespace-pre-wrap">{usar.texto}</p>
            <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Começar conversa</Button>
          </form>
        )}
      </Modal>
      <Modal title={base ? "Editar prompt" : "Novo prompt"} open={!!editar} onOpenChange={(o) => !o && setEditar(null)}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget), v = (c: string) => String(f.get(c) ?? ""); rodar(() => salvarPrompt({ id: base?.id, titulo: v("titulo"), categoria: v("categoria"), texto: v("texto") }), { aviso: "Prompt salvo", depois: () => setEditar(null) }); }}>
          <Input label="Título" name="titulo" required maxLength={80} defaultValue={base?.titulo} />
          <Input label="Categoria" name="categoria" required maxLength={40} list="categorias" defaultValue={base?.categoria} /><datalist id="categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
          <Textarea label="Texto" name="texto" required rows={6} maxLength={4000} defaultValue={base?.texto} hint="Escreva {{produto}} onde quiser um campo para preencher." />
          <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Salvar prompt</Button>
        </form>
      </Modal>
      <Confirm open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} title="Excluir este prompt?" note={`“${excluir?.titulo ?? ""}” será apagado e não dá para desfazer.`} action="Excluir prompt" onConfirm={() => { const alvo = excluir!.id; rodar(() => excluirPrompt(alvo), { aviso: "Prompt excluído" }); }} />
    </>
  );
}
