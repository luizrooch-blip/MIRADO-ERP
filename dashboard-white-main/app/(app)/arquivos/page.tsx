import type { Metadata } from "next";
import { Arquivos } from "@/components/telas/arquivos";
import { arquivos, espacoArquivos, opcoesProjeto, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Arquivos" };
export default async function Page({ searchParams }: PageProps<"/arquivos">) {
  const { projeto } = await searchParams;
  const [lista, projetos, limite, edita] = await Promise.all([arquivos(), opcoesProjeto(), espacoArquivos(), podeEditar()]);
  const inicial = projetos.find((p) => p.id === projeto)?.id;
  return <Arquivos key={inicial} lista={lista} projetos={projetos} limite={limite} edita={edita} inicial={inicial} />;
}
