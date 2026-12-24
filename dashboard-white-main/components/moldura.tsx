"use client";
import { Menu as IconeMenu, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui/button";
import { NavItem } from "@/components/ui/list";
import { Modal } from "@/components/ui/overlay";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { ativa, grupos, telas } from "@/lib/rotas";

type DoMenu = { aoIr?: () => void; contagem?: ReactNode };
// Quanto do caminho o círculo já andou, a cada 1/60 de segundo: sai rápido e pousa macio.
const PASSOS = [0, 0.16, 0.367, 0.545, 0.681, 0.775, 0.847, 0.897, 0.93, 0.955, 0.971, 0.982, 0.99, 0.994, 0.997, 0.999, 1];
/** O círculo preto desliza do item antigo para o novo. Devolve a ref do menu e uma função que guarda onde o círculo está agora. */
function useDesliza(aceso: string | undefined) {
  const menu = useRef<HTMLElement>(null), antes = useRef<number | null>(null);
  const altura = () => {
    const c = menu.current?.querySelector("[data-pilula]");
    return c ? c.getBoundingClientRect().top - menu.current!.getBoundingClientRect().top : null;
  };
  useLayoutEffect(() => {
    const c = menu.current?.querySelector<HTMLElement>("[data-pilula]"), de = antes.current, para = altura();
    antes.current = para;
    if (!c || de == null || para == null || Math.abs(de - para) < 1 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    c.animate(PASSOS.map((x) => ({ transform: `translateY(${(de - para) * (1 - x)}px)` })), (PASSOS.length - 1) * (1000 / 60));
  }, [aceso]);
  return [menu, () => { antes.current = altura() ?? antes.current; }] as const;
}

function Lista({ caminho: atual = "", aoIr, contagem }: { caminho?: string } & DoMenu) {
  // O item acende no clique, sem esperar a tela chegar.
  const [indo, setIndo] = useState<string | null>(null), [visto, setVisto] = useState(atual);
  if (visto !== atual) { setVisto(atual); setIndo(null); }
  // Se a tela não chegar (sem internet, por exemplo), volta para o item de onde saiu.
  useEffect(() => { if (!indo) return; const t = setTimeout(() => setIndo(null), 8000); return () => clearTimeout(t); }, [indo]);
  const caminho = indo ?? atual;
  const [menu, guardar] = useDesliza(telas.find((t) => ativa(t.href, caminho))?.href);
  return (
    <nav ref={menu} aria-label="Menu principal" className="grid grid-cols-1 gap-5">
      {grupos.map((g) => (
        <div key={g.titulo} className="grid">
          <p className="letreiro px-2.5 pb-2 text-text-muted curto:sr-only">{g.titulo}</p>
          {g.itens.map((i) => <NavItem key={i.href} {...i} active={ativa(i.href, caminho)} onClick={aoIr} onNavigate={() => { guardar(); setIndo(i.href); }} count={i.href === "/projetos" && contagem} />)}
        </div>
      ))}
    </nav>
  );
}
function ListaAtiva(p: DoMenu) {
  return <Lista caminho={usePathname()} {...p} />;
}
const Menu = (p: DoMenu) => <Suspense fallback={<Lista {...p} />}><ListaAtiva {...p} /></Suspense>;

function Caminho() {
  const caminho = usePathname();
  const tela = telas.find((t) => t.href !== "/" && ativa(t.href, caminho));
  return (
    <nav aria-label="Caminho" className="flex min-w-0 items-center gap-3 text-xs font-medium">
      {tela && <><Link href="/" className="hidden text-text-muted hover:text-text sm:inline">Início</Link><span aria-hidden className="hidden text-text-muted sm:inline">/</span></>}
      {tela ? <Link href={tela.href} className="truncate" aria-current={caminho === tela.href ? "page" : undefined}>{tela.label}</Link> : <span className="truncate">Início</span>}
    </nav>
  );
}

/** Símbolo próprio: um painel preto com uma janela branca. */
const Marca = () => (
  <Link href="/" aria-label="Dashboard White" className="flex min-w-0 items-center gap-2">
    <svg aria-hidden viewBox="0 0 32 32" className="size-6.5 shrink-0"><rect x="1" y="1" width="30" height="30" rx="9" fill="var(--c-accent)" /><path d="M9 9h7a7 7 0 0 1 0 14H9z" fill="var(--c-on-accent)" /><circle cx="16" cy="16" r="2.6" fill="var(--c-accent)" /></svg>
    <span className="text-[14.5px] leading-none font-semibold tracking-[-0.045em] whitespace-nowrap curto:sr-only">Dashboard White</span>
  </Link>
);
function recolher() {
  const h = document.documentElement.dataset, curto = h.menu === "curto";
  if (curto) delete h.menu; else h.menu = "curto";
  try { localStorage.setItem("menu", curto ? "" : "curto"); } catch {}
}

/** Menu lateral, cabeçalho e área da tela. */
export function Moldura({ busca, avisos, conta, espaco, eu, contagem, children }: Record<"busca" | "avisos" | "conta" | "espaco" | "eu" | "contagem" | "children", ReactNode>) {
  const [aberto, setAberto] = useState(false);
  const nova = useRef<HTMLAnchorElement>(null);
  // e.key falta quando o navegador preenche um campo sozinho.
  // ⌘J ou Ctrl+J: clica no botão de verdade, para o aviso de "não salvo" também valer aqui. O ⌘N é do navegador.
  useEffect(() => { const tecla = (e: KeyboardEvent) => { if (e.key?.toLowerCase() === "j" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) { e.preventDefault(); if (!document.querySelector("[role=dialog]")) nova.current?.click(); } }; addEventListener("keydown", tecla); return () => removeEventListener("keydown", tecla); }, []);
  // Página guardada pelo navegador (botão Voltar): confere de novo quem está na conta.
  useEffect(() => { const volta = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); }; addEventListener("pageshow", volta); return () => removeEventListener("pageshow", volta); }, []);
  return (
    <>
      <a href="#conteudo" className="sr-only z-50 rounded-md bg-accent px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Ir para o conteúdo</a>
      <aside data-rail className="vidro fixed inset-y-[33px] left-[33px] z-40 hidden w-(--sidebar) flex-col rounded-lg px-4 pt-5 pb-4 [background:var(--glass-rail)] curto:px-2 lg:flex">
        <div className="mb-4 flex items-center justify-between gap-2 pl-1.5 curto:flex-col curto:gap-3 curto:pl-0">
          <Marca />
          <button type="button" aria-label="Recolher ou mostrar o menu" title="Recolher ou mostrar o menu" onClick={recolher} className="raised grid size-8 shrink-0 place-items-center rounded-pill transition"><IconeMenu aria-hidden className="size-4" strokeWidth={1.75} /></button>
        </div>
        {espaco}
        <Link ref={nova} href="/conversas" title="Nova conversa (⌘J ou Ctrl+J)" className="preto mt-3.5 flex whitespace-nowrap h-10 shrink-0 items-center gap-3 rounded-pill px-4 font-medium transition hover:opacity-85 curto:justify-center curto:px-0"><Plus aria-hidden className="size-4.5" strokeWidth={1.75} /><span className="curto:sr-only">Nova conversa</span><kbd aria-hidden className="ml-auto font-sans text-2xs tracking-wider text-on-inverse-muted curto:hidden">⌘ J</kbd></Link>
        <div className="-mx-2 mt-4 min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-6 [mask:linear-gradient(black_calc(100%-2.5rem),transparent)] [scrollbar-width:none]"><Menu contagem={contagem} /></div>
        {conta}
      </aside>
      <div className="lg:quadro lg:pr-11 lg:pb-11 lg:pl-[calc(var(--sidebar)+35px)]">
        <div className="mx-auto max-w-(--content)">
          <header className="embacado sticky top-0 z-30 flex h-(--header) items-center gap-2 px-4 sm:px-8 lg:relative lg:z-auto lg:h-[88px] lg:border-b lg:border-(--glass-edge) lg:px-0 lg:before:hidden">
            <Modal side="left" title="Menu" open={aberto} onOpenChange={setAberto} trigger={<IconButton label="Abrir menu" className="-ml-2 lg:hidden"><IconeMenu /></IconButton>}>
              <div className="-mx-3 grid grid-cols-1 gap-6">{espaco}<Menu contagem={contagem} aoIr={() => setAberto(false)} />{conta}</div>
            </Modal>
            <Suspense><Caminho /></Suspense>
            <div className="ml-auto flex items-center gap-2 lg:gap-2.5">{busca}<ThemeToggle />{avisos}{eu}</div>
          </header>
          <main id="conteudo" tabIndex={-1} className="px-4 py-6 outline-none sm:px-8 sm:py-8 lg:px-0 lg:pt-8 lg:pb-0">{children}</main>
        </div>
      </div>
    </>
  );
}
