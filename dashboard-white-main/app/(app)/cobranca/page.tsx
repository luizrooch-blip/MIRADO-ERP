import type { Metadata } from "next";
import { CancelarPlano, Pagar } from "@/components/telas/botoes";
import { Topo } from "@/components/topo";
import { Table } from "@/components/ui/list";
import { Badge, Meter, Notice, Sheet, SheetHeader } from "@/components/ui/surface";
import { cobranca } from "@/lib/data";
import { data, numero, reais, tamanho } from "@/lib/formato";
import { pacotes, planos } from "@/lib/planos";

export const metadata: Metadata = { title: "Cobrança" };
export default async function Page({ searchParams }: PageProps<"/cobranca">) {
  const c = await cobranca(), plano = planos[c.plano], pago = (await searchParams).pago === "1";
  const nota = !c.ligado ? "O pagamento ainda não foi ligado. Os preços são provisórios." : !c.admin ? "Só quem administra o espaço pode pagar ou cancelar." : undefined;
  return (
    <>
      <Topo titulo="Cobrança" nota={nota} />
      {pago && <div className="mb-6"><Notice title="Pagamento recebido">Os créditos entram assim que o Stripe confirma, em geral em segundos. Se não aparecerem, atualize a página.</Notice></div>}
      {c.atrasado && <div className="mb-6"><Notice tone="error" title="O pagamento não passou" action={c.admin && <Pagar cartao>Atualizar cartão</Pagar>}>Atualize o cartão para não perder o plano.</Notice></div>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Sheet tone="inverse" className="flex flex-col">
          <h2 className="text-base font-semibold">Créditos</h2>
          <p className="wide mt-auto pt-8 text-display font-semibold">{numero(c.saldo)}</p>
          <p className="mb-4 text-on-inverse-muted">{numero(c.usados)} usados, renovam em {data(c.renova)}</p>
          <Meter inverse label="Créditos disponíveis" value={c.saldo} max={c.total} text={`${numero(c.saldo)} de ${numero(c.total)}`} />
        </Sheet>
        <Sheet className="flex flex-col">
          <SheetHeader title={`Plano ${plano.nome}`} note={c.termina ? `Cancelado, vale até ${data(c.termina)}` : plano.centavos ? `${reais(plano.centavos)} por mês` : "Sem custo"} />
          <ul className="mb-6 grid grid-cols-1 gap-2"><li>{numero(plano.creditos)} créditos por mês</li><li>{c.pessoas} de {c.lugares} {c.lugares === 1 ? "lugar usado" : "lugares usados"}</li><li>{tamanho(c.espaco)} para arquivos</li></ul>
          {c.admin && <div className="mt-auto flex flex-wrap gap-2">{c.assinante ? <><Pagar cartao>Cartão e recibos</Pagar>{!c.termina && <CancelarPlano />}</> : <Pagar variant="primary">Assinar o {planos.estudio.nome} por {reais(planos.estudio.centavos)}</Pagar>}</div>}
        </Sheet>
        <Sheet>
          <SheetHeader title="Comprar créditos" note="Não vencem no fim do mês" />
          <ul className="grid grid-cols-1 gap-4">{pacotes.map((p) => <li key={p.creditos} className="flex items-center justify-between gap-3"><span><strong className="block font-semibold">{numero(p.creditos)} créditos</strong><span className="text-text-muted">{reais(p.centavos)}</span></span>{c.admin && <Pagar creditos={p.creditos}>Comprar</Pagar>}</li>)}</ul>
        </Sheet>
        <Sheet className="lg:col-span-3">
          <SheetHeader title="Faturas" />
          {c.faturas.length ? <Table caption="Faturas" rows={c.faturas} rowKey={(f) => f.id} columns={[{ key: "d", title: "Data", cell: (f) => f.link ? <a href={f.link} target="_blank" rel="noreferrer" className="underline underline-offset-4">{data(f.em)}</a> : data(f.em) }, { key: "s", title: "Situação", cell: (f) => <Badge tone={f.status === "paga" ? "success" : f.status === "aberta" ? "warning" : "neutral"}>{{ paga: "Paga", aberta: "Em aberto", cancelada: "Cancelada" }[f.status]}</Badge> }, { key: "v", title: "Valor", end: true, cell: (f) => reais(f.centavos) }]} /> : <Notice title="Nenhuma fatura ainda">A primeira aparece aqui depois do primeiro pagamento.</Notice>}
        </Sheet>
      </div>
    </>
  );
}
