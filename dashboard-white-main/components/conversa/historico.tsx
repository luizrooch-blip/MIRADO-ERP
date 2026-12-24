"use client";
import { Ellipsis, History, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { Input, SearchInput } from "@/components/ui/field";
import { Confirm, Menu, Modal } from "@/components/ui/overlay";
import { editarConversa, excluirConversa } from "@/lib/acoes";
import type { ResumoConversa } from "@/lib/data/tipos";
import { contem, grupoDoDia } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

export function Historico({ lista, aoIr }: { lista: ResumoConversa[]; aoIr?: () => void }) {
  const caminho = usePathname(), router = useRouter();
  const [busca, setBusca] = useState("");
  const [renomear, setRenomear] = useState<ResumoConversa | null>(null);
  const [excluir, setExcluir] = useState<ResumoConversa | null>(null);
  const [pendente, rodar] = useAcao();

  const achadas = lista.filter((c) => contem(`${c.titulo} ${c.projeto ?? ""}`, busca));
  const grupos = new Map<string, ResumoConversa[]>();
  [...achadas.filter((c) => c.fixada), ...achadas.filter((c) => !c.fixada)].forEach((c) => { const g = c.fixada ? "Fixadas" : grupoDoDia(c.em); grupos.set(g, [...(grupos.get(g) ?? []), c]); });

  return (
    <>
      <div className="grid grid-cols-1 gap-3">
        <ButtonLink href="/conversas" onClick={aoIr} className="lg:hidden"><Plus />Nova conversa</ButtonLink>
        <SearchInput label="Buscar conversas" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="-mx-1 mt-4 flex-1 overflow-y-auto px-1 pb-2">
        {achadas.length === 0 && <p className="px-3 text-text-muted">{busca ? "Nenhuma conversa com essa palavra." : "Suas conversas aparecem aqui."}</p>}
        {[...grupos].map(([g, itens]) => (
          <section key={g} className="mb-4">
            <h2 className="px-3 pb-1 text-xs font-medium text-text-muted">{g}</h2>
            <ul>{itens.map((c) => {
              const aqui = caminho === `/conversas/${c.id}`;
              return (
                <li key={c.id} className={`group flex items-center rounded-md pr-1 transition-colors ${aqui ? "bg-surface ring-1 ring-border" : "hover:bg-sunken"}`}>
                  <Link href={`/conversas/${c.id}`} onClick={aoIr} aria-current={aqui ? "page" : undefined} title={c.titulo} className="min-w-0 flex-1 truncate rounded-md px-3 py-2 font-medium">{c.titulo}</Link>
                  <Menu trigger={<IconButton size="sm" label={`Opções de ${c.titulo}`} className="lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100 lg:data-[state=open]:opacity-100"><Ellipsis /></IconButton>} items={[
                    { label: c.fixada ? "Desafixar" : "Fixar", icon: c.fixada ? PinOff : Pin, onSelect: () => rodar(() => editarConversa(c.id, { fixada: !c.fixada })) },
                    { label: "Renomear", icon: Pencil, onSelect: () => setRenomear(c) },
                    { label: "Excluir", icon: Trash2, danger: true, onSelect: () => setExcluir(c) },
                  ]} />
                </li>
              );
            })}</ul>
          </section>
        ))}
      </div>
      <Modal title="Renomear conversa" open={!!renomear} onOpenChange={(o) => !o && setRenomear(null)}>
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const titulo = String(new FormData(e.currentTarget).get("titulo")); rodar(() => editarConversa(renomear!.id, { titulo }), { aviso: "Conversa renomeada", depois: () => setRenomear(null) }); }}>
          <Input label="Nome" name="titulo" required maxLength={80} defaultValue={renomear?.titulo} />
          <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Renomear</Button>
        </form>
      </Modal>
      <Confirm open={!!excluir} onOpenChange={(o) => !o && setExcluir(null)} title="Excluir esta conversa?" note={`“${excluir?.titulo ?? ""}” será apagada e não dá para desfazer.`} action="Excluir conversa" onConfirm={() => { const alvo = excluir!; rodar(() => excluirConversa(alvo.id), { aviso: "Conversa excluída", depois: () => { if (caminho === `/conversas/${alvo.id}`) router.push("/conversas"); } }); }} />
    </>
  );
}

export function HistoricoCelular({ lista }: { lista: ResumoConversa[] }) {
  const [open, setOpen] = useState(false);
  return <Modal side="right" title="Conversas" open={open} onOpenChange={setOpen} trigger={<Button><History />Histórico</Button>}><Historico lista={lista} aoIr={() => setOpen(false)} /></Modal>;
}
