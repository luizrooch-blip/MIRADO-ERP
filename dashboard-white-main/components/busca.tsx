"use client";
import { FileText, FolderClosed, MessageSquare, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CommandMenu } from "@/components/ui/overlay";
import { telas } from "@/lib/rotas";

type Item = { id: string; label: string };
export function Busca({ projetos = [], conversas = [], documentos = [] }: { projetos?: Item[]; conversas?: Item[]; documentos?: Item[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key?.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o); } };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, []);
  const ir = (href: string) => () => router.push(href);
  const grupo = (title: string, itens: Item[], icon: typeof Search, base: string) => ({ title, items: itens.map((i) => ({ ...i, icon, onSelect: ir(`${base}/${i.id}`) })) });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Buscar" className="flex h-11 shrink-0 items-center gap-3 rounded-pill px-3 text-xs text-text-muted transition hover:text-text sm:w-48">
        <Search aria-hidden className="size-4.5 shrink-0" strokeWidth={1.6} /><span className="hidden whitespace-nowrap sm:inline">Buscar no espaço</span><kbd className="ml-auto hidden whitespace-nowrap rounded-[6px] bg-surface/80 px-1.5 py-1 font-sans text-2xs leading-none tracking-wider sm:inline">⌘ K</kbd>
      </button>
      <CommandMenu open={open} onOpenChange={setOpen} groups={[
        { title: "Telas", items: telas.map((t) => ({ label: t.label, icon: t.icon, onSelect: ir(t.href) })) },
        grupo("Projetos", projetos, FolderClosed, "/projetos"), grupo("Conversas", conversas, MessageSquare, "/conversas"), grupo("Documentos", documentos, FileText, "/documentos"),
      ].filter((g) => g.items.length)} />
    </>
  );
}
