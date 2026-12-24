"use client";
import { useState } from "react";
import { Topo } from "@/components/topo";
import { Button } from "@/components/ui/button";
import { SearchInput, Textarea } from "@/components/ui/field";
import { Notice, Sheet } from "@/components/ui/surface";
import { pedirAjuda } from "@/lib/acoes";
import { contem } from "@/lib/formato";
import { useAcao } from "@/lib/usar-acao";

const perguntas = [
  ["O que são créditos?", "São o que a IA gasta. Uma resposta usa de 5 a 25 créditos e uma ajuda no texto usa 10."],
  ["O que acontece quando os créditos acabam?", "Você continua vendo tudo, mas não cria nada novo com a IA até a renovação ou a compra de mais créditos."],
  ["Quem vê minhas conversas?", "As conversas soltas são só suas. As de um projeto podem ser lidas pela equipe."],
  ["Para que serve o contexto do projeto?", "Para você não repetir a mesma explicação. A IA lê o contexto antes de cada resposta daquele projeto."],
  ["Como recupero um texto antigo?", "Abra o documento, clique em Versões, escolha a data e volte para ela. Depois, salve."],
  ["Posso usar no celular?", "Sim. Abra o mesmo endereço no navegador do celular."],
];
export function Ajuda() {
  const [busca, setBusca] = useState("");
  const [pendente, rodar] = useAcao();
  const achadas = perguntas.filter(([p, r]) => contem(`${p} ${r}`, busca));
  return (
    <div className="max-w-2xl">
      <Topo titulo="Ajuda" nota="As dúvidas mais comuns." />
      <SearchInput label="Buscar na ajuda" className="mb-6" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {achadas.length ? <Sheet className="divide-y py-2 sm:py-2">{achadas.map(([p, r]) => <details key={p} className="py-4"><summary className="font-semibold">{p}</summary><p className="mt-2 text-text-muted">{r}</p></details>)}</Sheet> : <Notice title="Nada sobre isso ainda">Tente outra palavra, como “créditos” ou “projeto”.</Notice>}
      <Sheet className="mt-6">
        <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const forma = e.currentTarget, t = String(new FormData(forma).get("texto")); rodar(() => pedirAjuda(t), { aviso: "Mensagem enviada", depois: () => forma.reset() }); }}>
          <Textarea label="Não achou? Escreva para a gente" name="texto" required rows={4} maxLength={5000} hint="A resposta chega no seu e-mail." />
          <Button type="submit" variant="primary" loading={pendente} className="justify-self-end">Enviar mensagem</Button>
        </form>
      </Sheet>
    </div>
  );
}
