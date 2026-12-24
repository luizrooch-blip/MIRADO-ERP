import { ArrowUpRight, ChartNoAxesColumn, Download, FileText, FolderClosed, FolderPlus, Image as Imagem, MessageSquare, Plus, Sparkles, TrendingDown, TrendingUp, Upload, Zap, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Aneis, Anel, Faixa, Ritmo, Rosca, Semanas, tom } from "@/components/charts/vidro";
import { Entra, Sobe } from "@/components/entra";
import { Escultura } from "@/components/escultura";
import { Quando } from "@/components/topo";
import { ButtonLink } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list";
import { Avatar, Skeleton } from "@/components/ui/surface";
import { painel } from "@/lib/data";
import { nomeTipo, nomesStatus, nomesTipo, type StatusProjeto } from "@/lib/data/tipos";
import { contar, numero, saudacao, tamanho } from "@/lib/formato";
import { diasCurtos } from "@/lib/semana";

type P = Awaited<ReturnType<typeof painel>>;
const Vazio = ({ children }: { children: React.ReactNode }) => <p className="text-text-muted">{children}</p>;

/** Cartão do Início: título, uma linha e a seta que leva à tela. */
function Cartao({ titulo, nota, href, icon: Icon, preto, className, children }: { titulo: string; nota?: string; href: string; icon?: LucideIcon; preto?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <Entra className={`flex min-w-0 flex-col rounded-lg p-5 sm:min-h-[286px] sm:p-6 ${preto ? "preto" : "vidro"} ${className ?? ""}`}>
      <header className="mb-5 flex items-start justify-between gap-4">
        <div className="min-w-0"><h2 className="flex items-center gap-2 text-base font-semibold tracking-[-0.02em]">{Icon && <Icon aria-hidden className="size-4.5" strokeWidth={1.6} />}{titulo}</h2>{nota && <p className={`mt-0.5 text-xs ${preto ? "text-on-inverse-muted" : "text-text-muted"}`}>{nota}</p>}</div>
        <Link href={href} aria-label={`Abrir: ${titulo}`} className="-m-2 grid size-9 shrink-0 place-items-center rounded-pill transition hover:translate-x-0.5 hover:-translate-y-0.5"><ArrowUpRight aria-hidden className="size-4.5" strokeWidth={1.6} /></Link>
      </header>
      {children}
    </Entra>
  );
}

function Variacao({ agora, antes }: { agora: number; antes: number }) {
  const p = antes ? ((agora - antes) / antes) * 100 : 0, Icone = p < 0 ? TrendingDown : TrendingUp;
  return <p className="text-right"><span className="flex items-center justify-end gap-1.5 text-base tabular-nums"><Icone aria-hidden className="size-4" strokeWidth={1.6} />{antes ? `${p > 0 ? "+" : ""}${p.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : `+${numero(agora)}`}</span><span className="text-2xs text-text-muted">que na semana anterior</span></p>;
}

/** A peça de vidro, o convite para criar e os créditos. */
function Vitrine({ c }: { c: P["creditos"] }) {
  return (
    <Entra className="vidro-claro relative min-h-[345px] overflow-hidden rounded-lg">
      <Escultura className="absolute! -top-4 left-1/2 size-[292px] -translate-x-1/2" />
      <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-2 sm:inset-x-7">
        <Link href="/conversas" className="raised flex h-12 items-center gap-2 rounded-pill pr-2 pl-4 font-medium whitespace-nowrap sm:gap-3 sm:pl-5 transition hover:-translate-y-0.5">Criar algo agora<span aria-hidden className="grid size-7 place-items-center rounded-pill bg-accent text-on-accent"><ArrowUpRight className="size-4" strokeWidth={1.75} /></span></Link>
        <Link href="/cobranca" className="preto flex h-[62px] items-center gap-3 rounded-md px-3 transition hover:-translate-y-0.5"><span className="max-[430px]:hidden"><Anel label="Créditos disponíveis" valor={c.saldo} max={c.total} /></span><span className="pr-1 sm:pr-2"><span className="block text-xs">Créditos</span><strong className="wide block text-lg leading-6 font-semibold"><Sobe valor={c.saldo} /></strong></span><ArrowUpRight aria-hidden className="size-4 self-center" strokeWidth={1.6} /></Link>
      </div>
    </Entra>
  );
}

function Pulso({ p }: { p: P }) {
  const mini = [{ label: "Conversas", valor: p.conversasNovas, href: "/conversas" }, { label: "Imagens", valor: p.imagens, href: "/imagens" }, { label: "Projetos", valor: p.projetos.ativo, href: "/projetos" }];
  const soma = mini.reduce((s, m) => s + m.valor, 0) || 1;
  return (
    <Entra className="vidro-claro flex min-h-[345px] flex-col rounded-lg p-5 sm:px-8 sm:py-6">
      <div className="flex items-center justify-between gap-4"><h2 className="letreiro font-semibold!">Ritmo da semana</h2><span className="letreiro rounded-pill border border-text/20 px-2.5 py-0.5 text-[10px]! text-text-muted">7 dias</span></div>
      <div className="mt-4 flex items-center justify-between gap-x-4">
        <p className="flex items-center gap-3"><strong className="wide text-display font-semibold whitespace-nowrap"><Sobe valor={p.atividades} /></strong><span><span className="block">{p.atividades === 1 ? "criação com a IA" : "criações com a IA"}</span><span className="text-2xs text-text-muted">Conversas, imagens e textos</span></span></p>
        <Variacao agora={p.atividades} antes={p.atividadesAntes} />
      </div>
      <div className="my-auto py-4"><Ritmo dias={diasCurtos} atual={p.dias} antes={p.diasAntes} /></div>
      <ul className="grid grid-cols-3 gap-4">{mini.map((m, i) => (
        <li key={m.label}><p className="flex items-center gap-1.5 text-2xs text-text-muted"><i aria-hidden className="size-1.5 shrink-0 rounded-pill" style={{ background: tom(i) }} /><span className="truncate">{m.label}</span><span className="ml-auto text-sm font-medium text-text tabular-nums">{numero(m.valor)}</span></p><div aria-hidden className="mt-1.5 h-[3px] rounded-pill bg-text/15"><div className="cresce-x h-full rounded-pill bg-chart" style={{ width: `${(m.valor / soma) * 100}%` }} /></div></li>
      ))}</ul>
    </Entra>
  );
}

function Numeros({ p }: { p: P }) {
  const itens: { label: string; valor: number; icon: LucideIcon; chip?: string; nota: string; parte?: number }[] = [
    { label: "Conversas", valor: p.conversas, icon: MessageSquare, chip: p.conversasNovas ? `+${numero(p.conversasNovas)}` : undefined, nota: "com mensagem nesta semana" },
    { label: "Créditos usados", valor: p.creditos.usados, icon: Zap, chip: `${Math.round((p.creditos.usados / (p.creditos.total || 1)) * 100)}%`, nota: `de ${numero(p.creditos.total)} neste período`, parte: p.creditos.usados / (p.creditos.total || 1) },
    { label: "Projetos ativos", valor: p.projetos.ativo, icon: FolderClosed, chip: p.projetos.concluido ? `+${p.projetos.concluido}` : undefined, nota: contar(p.projetos.concluido, "já concluído", "já concluídos") },
    { label: "Imagens criadas", valor: p.imagens, icon: Imagem, chip: p.favoritas ? `+${numero(p.favoritas)}` : undefined, nota: contar(p.favoritas, "favorita", "favoritas") },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {itens.map(({ icon: Icon, ...s }) => {
        const preto = s.parte != null;
        return (
          <Entra key={s.label} className={`relative flex min-h-[137px] min-w-0 flex-col rounded-[20px] p-4 sm:p-5 ${preto ? "preto" : "vidro"}`}>
            <dt className={`flex items-start justify-between gap-2 ${preto ? "text-on-inverse-muted" : "text-text-muted"}`}>{s.label}<Icon aria-hidden className="size-4.5 shrink-0" strokeWidth={1.4} /></dt>
            <dd className="mt-auto flex flex-wrap items-center gap-x-2.5 pt-3"><strong className="wide text-xl font-semibold sm:text-[34px] sm:leading-10"><Sobe valor={s.valor} /></strong>{s.chip && <span className={`flex items-center gap-1 rounded-[7px] px-1.5 py-0.5 text-2xs tabular-nums ${preto ? "bg-on-inverse/12" : "bg-text/6 text-success"}`}>{!preto && <TrendingUp aria-hidden className="size-3" />}{s.chip}</span>}</dd>
            <dd className={`mt-2 text-2xs ${preto ? "pr-14 text-on-inverse-muted" : "text-text-muted"}`}>{s.nota}</dd>
            {preto && <dd aria-hidden className="absolute right-5 bottom-6 h-0.5 w-10 rounded-pill bg-on-inverse/20"><div className="cresce-x h-full rounded-pill bg-on-inverse" style={{ width: `${Math.min(1, s.parte!) * 100}%` }} /></dd>}
          </Entra>
        );
      })}
    </dl>
  );
}

function Barras({ itens }: { itens: { label: string; value: number }[] }) {
  const max = Math.max(1, ...itens.map((i) => i.value));
  return <ul className="grid grid-cols-1 gap-2.5">{itens.map((i, k) => <li key={k} className="grid grid-cols-[minmax(0,1fr)_45%] items-center gap-4"><span className="truncate">{i.label}</span><span className="flex items-center gap-2"><span aria-hidden className="cresce-x h-1 rounded-pill bg-chart" style={{ width: `calc(${(i.value / max) * 100}% - 1.5rem)` }} /><span className="ml-auto tabular-nums">{numero(i.value)}</span></span></li>)}</ul>;
}

async function Painel() {
  const p = await painel();
  const status = (["ativo", "pausado", "concluido"] as StatusProjeto[]).map((s) => ({ label: `${nomesStatus[s]}${p.projetos[s] === 1 ? "" : "s"}`, value: p.projetos[s], texto: numero(p.projetos[s]) }));
  const projetos = status.reduce((s, i) => s + i.value, 0), maisUsado = Math.max(1, ...p.prompts.map((x) => x.usos)), ativos = p.equipe.filter((e) => e.status === "ativa");
  return (
    <div className="em-ordem grid grid-cols-1 gap-5">
      <section className="mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <p className="letreiro mb-3 text-text-muted">Seu espaço de trabalho</p>
          <h1 className="wide text-xl font-semibold sm:text-display">Suas ideias começam aqui.</h1>
          <p className="mt-2.5 text-text-muted">{saudacao()}, {p.nome.split(" ")[0]}. {p.novo ? "Escolha por onde começar." : `Você tem ${contar(p.conversas, "conversa", "conversas")} e ${contar(p.projetos.ativo, "projeto ativo", "projetos ativos")}.`}</p>
        </div>
        <ButtonLink href="/projetos?novo=1"><Plus />Novo projeto</ButtonLink>
      </section>

      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2">
        <Vitrine c={p.creditos} />
        {p.novo ? (
          <section className="vidro-claro flex min-h-[345px] flex-col rounded-lg p-5 sm:px-8 sm:py-6">
            <h2 className="letreiro mb-5 font-semibold!">Por onde começar</h2>
            <div className="my-auto grid grid-cols-1 gap-2.5">
              <ListRow href="/conversas" icon={MessageSquare} title="Converse com a IA" note="Peça um texto, uma ideia ou um resumo" />
              <ListRow href="/projetos?novo=1" icon={FolderPlus} title="Crie um projeto" note="Junte conversas e arquivos de um mesmo trabalho" />
              <ListRow href="/arquivos" icon={Upload} title="Envie um arquivo" note="A IA pode usar o que está nele" />
            </div>
          </section>
        ) : <Pulso p={p} />}
      </div>

      {!p.novo && (
        <>
          <Numeros p={p} />
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            <Cartao titulo="Conversas por projeto" nota="Quantas em cada um" href="/projetos">{p.porProjeto.length ? <Barras itens={p.porProjeto} /> : <Vazio>Nenhuma conversa ainda.</Vazio>}</Cartao>
            <Cartao titulo="Para onde vão os créditos" nota="Neste período" href="/uso">{p.creditos.porUso.length ? <Rosca itens={p.creditos.porUso} unidade="créditos" /> : <Vazio>Nenhum crédito usado neste período.</Vazio>}</Cartao>
            <Cartao preto titulo="Créditos por semana" nota="Últimas quatro semanas" icon={ChartNoAxesColumn} href="/uso" className="md:col-span-2 xl:col-span-1"><Semanas unidade="Créditos" itens={p.creditos.semanas.map((valor, i, l) => ({ nome: i === l.length - 1 ? "Atual" : `Sem. ${i + 1}`, valor }))} /></Cartao>
            <Cartao titulo="Situação dos projetos" nota="Em que pé está cada um" href="/projetos"><p className="mb-3"><strong className="wide mr-2 text-xl font-semibold">{numero(projetos)}</strong><span className="text-xs text-text-muted">{projetos === 1 ? "projeto" : "projetos"}</span></p><Faixa itens={status} /></Cartao>
            <Cartao titulo="Espaço em arquivos" nota={`${tamanho(p.armazenamento.usado)} de ${tamanho(p.armazenamento.limite)}`} href="/arquivos">{p.armazenamento.porTipo.length ? <Faixa alta itens={p.armazenamento.porTipo.slice(0, 4).map((t) => ({ label: nomesTipo[t.tipo], value: t.value, texto: tamanho(t.value) }))} /> : <Vazio>Nenhum arquivo ainda.</Vazio>}</Cartao>
            <Cartao titulo="Prompts mais usados" nota="Quantas vezes cada um" icon={Sparkles} href="/prompts" className="md:col-span-2 xl:col-span-1">
              {p.prompts.length ? (
                <div className="flex items-center gap-4">
                  <span className="max-[420px]:hidden"><Aneis valores={p.prompts.map((x) => x.usos)}><Sparkles className="size-4" strokeWidth={1.6} /></Aneis></span>
                  <ol className="grid min-w-0 flex-1 grid-cols-1 gap-1.5">{p.prompts.map((x, i) => <li key={x.id} className="flex items-center gap-3 rounded-sm border border-text/8 bg-text/4 px-2.5 py-1.5 text-xs"><span className="min-w-0 flex-1"><span className="block truncate">{x.titulo}</span><span aria-hidden className="mt-1 block h-[3px] rounded-pill bg-text/10"><span className="cresce-x block h-full rounded-pill" style={{ width: `${(x.usos / maisUsado) * 78}%`, background: tom(i) }} /></span></span><strong className="font-semibold tabular-nums">{numero(x.usos)}<span className="sr-only">{x.usos === 1 ? " vez" : " vezes"}</span></strong></li>)}</ol>
                </div>
              ) : <Vazio>Salve um prompt para reaproveitar.</Vazio>}
            </Cartao>
          </div>

          <section className="vidro min-w-0 rounded-lg p-5 sm:p-6">
            <header className="mb-4 flex items-center justify-between gap-4"><div><h2 className="text-base font-semibold tracking-[-0.02em]">Continue de onde parou</h2><p className="mt-0.5 text-xs text-text-muted">Suas conversas mais recentes</p></div><Link href="/conversas" className="flex items-center gap-2 text-xs underline-offset-4 hover:underline">Ver todas<ArrowUpRight aria-hidden className="size-4" strokeWidth={1.6} /></Link></header>
            {p.recentes.length ? <div className="grid grid-cols-1 gap-2.5">{p.recentes.map((c) => <ListRow key={c.id} href={`/conversas/${c.id}`} icon={MessageSquare} title={c.titulo} note={c.projeto ?? "Sem projeto"} meta={<Quando em={c.em} />} />)}</div> : <Vazio>Nenhuma conversa ainda.</Vazio>}
          </section>

          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[58fr_40fr]">
            <section className="vidro min-w-0 rounded-lg p-5 sm:min-h-[296px] sm:p-6">
              <header className="mb-3 flex items-center justify-between gap-4"><h2 className="text-base font-semibold tracking-[-0.02em]">Arquivos à mão</h2><Link href="/arquivos" className="flex items-center gap-2 text-xs underline-offset-4 hover:underline">Ver arquivos<ArrowUpRight aria-hidden className="size-4" strokeWidth={1.6} /></Link></header>
              {p.arquivos.length ? <ul>{p.arquivos.map((a) => {
                const doc = a.tipo === "documento", classe = "grid size-9 shrink-0 place-items-center rounded-pill transition hover:bg-surface", nome = `${doc ? "Abrir" : "Baixar"} ${a.nome}`;
                return <li key={a.id} className="flex items-center gap-3 border-b border-text/10 py-2.5 last:border-0"><span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-sm bg-accent text-on-accent">{a.tipo === "imagem" ? <Imagem className="size-4" strokeWidth={1.6} /> : <FileText className="size-4" strokeWidth={1.6} />}</span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.nome}</span><span className="block text-2xs text-text-muted">{nomeTipo[a.tipo]}, {tamanho(a.tamanho)}</span></span>{doc ? <Link href={`/documentos/${a.id}`} aria-label={nome} className={classe}><ArrowUpRight aria-hidden className="size-4.5" strokeWidth={1.6} /></Link> : <a href={`/api/arquivos/${a.id}`} aria-label={nome} className={classe}><Download aria-hidden className="size-4.5" strokeWidth={1.6} /></a>}</li>;
              })}</ul> : <Vazio>Nenhum arquivo ainda.</Vazio>}
            </section>
            <section className="preto flex min-w-0 flex-col rounded-lg p-6">
              <p className="letreiro flex justify-between text-on-inverse-muted">Equipe<Link href="/equipe" aria-label="Abrir: Equipe" className="-m-2 grid size-9 place-items-center rounded-pill text-on-inverse"><ArrowUpRight aria-hidden className="size-4.5" strokeWidth={1.6} /></Link></p>
              <h2 className="mt-1 mb-6 text-[28px] leading-8 font-normal tracking-[-0.03em]">Bons projetos<br />têm boa companhia.</h2>
              <dl className="mt-auto flex gap-8">{[["Pessoas", ativos.length], ["Lugares livres", Math.max(0, p.lugares - p.equipe.length)], ["Convites", p.equipe.length - ativos.length]].map(([n, v]) => <div key={n} className="flex flex-col-reverse"><dt className="text-2xs text-on-inverse-muted">{n}</dt><dd className="text-lg tabular-nums">{v}</dd></div>)}</dl>
              <div aria-hidden className="my-5 h-1 rounded-pill bg-on-inverse/15"><div className="h-full rounded-pill bg-on-inverse" style={{ width: `${Math.min(100, (p.equipe.length / (p.lugares || 1)) * 100)}%` }} /></div>
              <div className="flex items-center justify-between gap-4"><span className="flex">{ativos.slice(0, 5).map((e) => <span key={e.id} className="-ml-1.5 rounded-pill border-2 border-inverse first:ml-0"><Avatar name={e.nome} foto={e.foto} size={26} /></span>)}</span><Link href="/equipe" className="flex items-center gap-2 underline-offset-4 hover:underline">Ver equipe<Plus aria-hidden className="size-4" strokeWidth={1.6} /></Link></div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function Carregando() {
  return (
    <div role="status" className="grid grid-cols-1 gap-5">
      <span className="sr-only">Carregando o painel</span>
      <div className="mb-3 grid grid-cols-1 gap-3"><Skeleton className="h-4 w-32" /><Skeleton className="h-12 max-w-lg" /><Skeleton className="h-4 w-64" /></div>
      <div className="grid grid-cols-1 gap-3.5 xl:grid-cols-2"><Skeleton className="h-[345px] rounded-lg" /><Skeleton className="h-[345px] rounded-lg" /></div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[137px] rounded-[20px]" />)}</div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<Carregando />}><Painel /></Suspense>;
}
