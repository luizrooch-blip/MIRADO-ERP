"use client";
import { Bell, FileText, FolderClosed, House, Image as ImageIcon, MessageSquare, Plus, Search, Settings, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { BarList, Grafico } from "@/components/charts/charts";
import { Relevo } from "@/components/charts/relevo";
import { Button, IconButton } from "@/components/ui/button";
import { Input, SearchInput, Select, Switch, Textarea } from "@/components/ui/field";
import { ListRow, NavItem, Table } from "@/components/ui/list";
import { CommandMenu, Modal, ModalClose, Tabs, Tooltip } from "@/components/ui/overlay";
import { Avatar, Badge, Meter, Notice, Sheet, SheetHeader, Skeleton, StatStrip } from "@/components/ui/surface";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { semana } from "@/lib/exemplos";
import { manchete } from "@/lib/semana";

const telas = [["Início", House], ["Conversas", MessageSquare], ["Imagens", ImageIcon], ["Projetos", FolderClosed], ["Configurações", Settings]] as const;
const equipe = [{ nome: "Marina Duarte", papel: "Administra", status: "Ativa" }, { nome: "Caio Prado", papel: "Edita", status: "Ativo" }, { nome: "Lia Torres", papel: "Só lê", status: "Convidada" }];

export function Galeria() {
  const [busca, setBusca] = useState(false);
  return (
    <main className="mx-auto grid max-w-(--content) grid-cols-1 gap-6 px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex items-center justify-between gap-4">
        <p className="font-semibold">Componentes do Dashboard White</p>
        <ThemeToggle />
      </header>

      <section className="grid items-center gap-x-12 gap-y-6 py-4 lg:grid-cols-[5fr_7fr]">
        <div>
          <h1 className="wide text-xl font-semibold sm:text-display">{manchete(semana)}</h1>
          <p className="mt-4 max-w-md text-base text-text-muted">Cada coluna é um horário da sua semana. Quanto mais alta, mais você usou o espaço.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" size="lg"><Plus />Nova conversa</Button>
            <Button size="lg">Ver projetos</Button>
          </div>
        </div>
        <Relevo semana={semana} />
      </section>

      <StatStrip items={[{ label: "Conversas no mês", value: "318", delta: "26 a mais que em novembro" }, { label: "Créditos usados", value: "4.120", delta: "de 12.000" }, { label: "Projetos ativos", value: "5", delta: "1 começou esta semana" }, { label: "Imagens criadas", value: "94", delta: "12 a menos que em novembro" }]} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Sheet className="lg:col-span-2"><Grafico tipo="linha" titulo="Conversas por dia" nota="Esta semana e a anterior" unidade="conversas" series={[{ key: "atual", label: "Esta semana" }, { key: "antes", label: "Semana anterior", quiet: true }]} dados={[["Seg", 14, 11], ["Ter", 18, 15], ["Qua", 17, 19], ["Qui", 26, 17], ["Sex", 15, 16], ["Sáb", 6, 8], ["Dom", 7, 4]].map(([nome, atual, antes]) => ({ nome: String(nome), atual, antes }))} /></Sheet>
        <Sheet tone="inverse" className="flex flex-col">
          <h2 className="text-base font-semibold">Créditos</h2>
          <p className="wide mt-auto pt-10 text-display font-semibold">7.880</p>
          <p className="mb-4 text-on-inverse-muted">disponíveis até 1º de janeiro</p>
          <Meter inverse label="Créditos disponíveis" value={7880} max={12000} text="7.880 de 12.000" />
        </Sheet>
        <Sheet><Grafico tipo="coluna" titulo="Créditos por semana" unidade="créditos" series={[{ key: "v", label: "Créditos" }]} dados={[["Sem. 1", 880], ["Sem. 2", 1040], ["Sem. 3", 930], ["Sem. 4", 1270]].map(([nome, v]) => ({ nome: String(nome), v }))} /></Sheet>
        <Sheet><SheetHeader title="Créditos por uso" /><BarList items={[{ label: "Conversas", value: 2310 }, { label: "Imagens", value: 1290 }, { label: "Documentos", value: 520 }]} /></Sheet>
        <Sheet><SheetHeader title="Conversas recentes" /><div className="-mx-3"><ListRow icon={MessageSquare} title="Cardápio de verão" note="Padaria Aurora" meta="há 8 min" /><ListRow icon={MessageSquare} title="Roteiro do episódio 12" note="Podcast Quintal" meta="há 1 h" /><ListRow icon={FileText} title="Proposta para a clínica" note="Sem projeto" meta="ontem" /></div></Sheet>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Sheet>
          <SheetHeader title="Botões" note="Levantados em repouso, afundados ao apertar" />
          <div className="flex flex-wrap items-center gap-3"><Button variant="primary">Salvar</Button><Button>Cancelar</Button><Button variant="ghost">Ver tudo</Button><Button variant="danger"><Trash2 />Excluir</Button></div>
          <div className="mt-4 flex flex-wrap items-center gap-3"><Button variant="primary" loading>Salvando</Button><Button disabled>Indisponível</Button><Button size="sm">Pequeno</Button><IconButton label="Adicionar" variant="secondary"><Plus /></IconButton></div>
        </Sheet>
        <Sheet>
          <SheetHeader title="Janelas e avisos" />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => setBusca(true)}><Search />Buscar</Button>
            <Modal title="Novo projeto" trigger={<Button><Plus />Novo projeto</Button>}><form className="grid gap-4" onSubmit={(e) => e.preventDefault()}><Input label="Nome do projeto" placeholder="Ex.: Site da clínica" /><Textarea label="Sobre o projeto" hint="A IA usa este texto como contexto." /><div className="flex justify-end gap-3"><ModalClose asChild><Button>Cancelar</Button></ModalClose><ModalClose asChild><Button variant="primary" onClick={() => toast("Projeto criado")}>Criar projeto</Button></ModalClose></div></form></Modal>
            <Modal side="right" title="Notificações" trigger={<Button><Bell />Notificações</Button>}><ListRow icon={FolderClosed} title="Caio entrou no projeto" note="Padaria Aurora" meta="há 20 min" className="-mx-3" /></Modal>
            <Button onClick={() => toast("Alterações salvas")}>Mostrar aviso</Button>
            <Tooltip text="Dica curta"><Button variant="ghost">Passe o mouse</Button></Tooltip>
          </div>
        </Sheet>
        <Sheet className="grid gap-4"><SheetHeader title="Campos" /><SearchInput label="Buscar projetos" /><Input label="E-mail" type="email" defaultValue="marina@" error="Complete o e-mail, como nome@empresa.com." /><Select label="Papel na equipe" defaultValue="edita"><option value="admin">Administra</option><option value="edita">Edita</option><option value="le">Só lê</option></Select><Switch label="Resumo semanal" hint="Um e-mail toda segunda-feira" defaultChecked /><Switch label="Avisos de créditos" /></Sheet>
        <div className="grid gap-6">
          <Sheet><Tabs label="Projeto" items={[{ value: "a", label: "Equipe", content: <Table caption="Equipe" rows={equipe} rowKey={(r) => r.nome} columns={[{ key: "n", title: "Pessoa", cell: (r) => <span className="flex items-center gap-3 whitespace-nowrap"><Avatar name={r.nome} size={28} />{r.nome}</span> }, { key: "p", title: "Papel", cell: (r) => r.papel }, { key: "s", title: "Situação", cell: (r) => <Badge tone={r.status.startsWith("Ativ") ? "success" : "neutral"}>{r.status}</Badge> }]} /> }, { value: "b", label: "Arquivos", content: <Notice title="Nenhum arquivo ainda" action={<Button>Enviar arquivo</Button>}>Envie um arquivo para usar nas conversas deste projeto.</Notice> }]} /></Sheet>
          <Sheet><SheetHeader title="Menu" /><nav aria-label="Exemplo de menu" className="grid max-w-60 gap-1">{telas.map(([l, I], i) => <NavItem key={l} href="#menu" icon={I} label={l} active={i === 0} count={l === "Projetos" ? 5 : undefined} />)}</nav></Sheet>
        </div>
        <Sheet><SheetHeader title="Carregando" /><div role="status" className="grid gap-3"><span className="sr-only">Carregando</span><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5" /><Skeleton className="h-5 w-4/5" /></div></Sheet>
        <Notice tone="error" title="As conversas não carregaram" action={<Button>Tentar de novo</Button>}>Verifique sua conexão com a internet e tente de novo.</Notice>
      </div>
      <CommandMenu open={busca} onOpenChange={setBusca} groups={[{ title: "Telas", items: telas.map(([label, icon]) => ({ label, icon, onSelect: () => toast(`Abriria: ${label}`) })) }]} />
    </main>
  );
}
