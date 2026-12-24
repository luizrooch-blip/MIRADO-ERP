import type { Metadata } from "next";
import { BarList, Grafico } from "@/components/charts/charts";
import { Relevo } from "@/components/charts/relevo";
import { ExportarCSV } from "@/components/telas/botoes";
import { Topo } from "@/components/topo";
import { ButtonLink } from "@/components/ui/button";
import { Notice, Sheet, SheetHeader, StatStrip } from "@/components/ui/surface";
import { uso } from "@/lib/data";
import { numero } from "@/lib/formato";
import { dias, diasCurtos, manchete } from "@/lib/semana";

export const metadata: Metadata = { title: "Uso" };
export default async function Page() {
  const u = await uso();
  if (!u.usados) return <><Topo titulo="Uso" /><Notice title="Nada usado ainda" action={<ButtonLink href="/conversas">Nova conversa</ButtonLink>}>Os gráficos aparecem depois da primeira conversa.</Notice></>;
  const total = u.dias.reduce((a, b) => a + b, 0), melhor = u.dias.indexOf(Math.max(...u.dias));
  return (
    <>
      <Topo titulo="Uso" nota="Quanto a equipe usou a IA nas últimas quatro semanas."><ExportarCSV linhas={[["Tipo", "Item", "Valor"], ...u.porUso.map((x) => ["Créditos por uso", x.label, x.value]), ...u.projetos.map((x) => ["Créditos por projeto", x.label, x.value]), ...u.pessoas.map((x) => ["Créditos por pessoa", x.label, x.value]), ...u.dias.map((v, i) => ["Atividades por dia", dias[i], v]), ...(u.tokens ? [["Tokens da IA", "Total", u.tokens]] : [])]} /></Topo>
      <div className="grid grid-cols-1 gap-6">
        <StatStrip items={[{ label: "Créditos usados", value: numero(u.usados), destaque: true }, { label: "Atividades na semana", value: numero(total) }, { label: "Média por dia", value: numero(Math.round(total / 7)) }, { label: "Dia mais ativo", value: dias[melhor][0].toUpperCase() + dias[melhor].slice(1) }]} />
        <Sheet><Grafico tipo="linha" titulo="Atividades por dia" unidade="atividades" series={[{ key: "atual", label: "Últimos 7 dias" }, { key: "antes", label: "Semana anterior", quiet: true }]} dados={diasCurtos.map((nome, i) => ({ nome, atual: u.dias[i], antes: u.diasAntes[i] }))} /></Sheet>
        <Sheet><SheetHeader title="Horários da semana" note={`${manchete(u.semana)} Quanto mais alta a coluna, mais uso.`} /><div className="mx-auto max-w-3xl"><Relevo semana={u.semana} /></div></Sheet>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Sheet><Grafico tipo="coluna" titulo="Créditos por semana" unidade="créditos" series={[{ key: "v", label: "Créditos" }]} dados={u.semanas.map((v, i, l) => ({ nome: i === l.length - 1 ? "Atual" : `Sem. ${i + 1}`, v }))} /></Sheet>
          <Sheet><SheetHeader title="Créditos por uso" note={u.tokens ? `${numero(u.tokens)} tokens da IA` : undefined} /><BarList items={u.porUso} /></Sheet>
          <Sheet><SheetHeader title="Créditos por projeto" /><BarList items={u.projetos.slice(0, 8)} /></Sheet>
          <Sheet><SheetHeader title="Créditos por pessoa" /><BarList items={u.pessoas} /></Sheet>
        </div>
      </div>
    </>
  );
}
