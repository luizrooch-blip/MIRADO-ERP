import type { Metadata } from "next";
import { Projetos } from "@/components/telas/projetos";
import { modelos, podeEditar, projetos } from "@/lib/data";

export const metadata: Metadata = { title: "Projetos" };
export default async function Page({ searchParams }: PageProps<"/projetos">) {
  const { novo, modelo } = await searchParams;
  const [lista, opcoes, edita] = await Promise.all([projetos(), modelos(), podeEditar()]);
  return <Projetos key={novo ? "novo" : "lista"} lista={lista} modelos={opcoes} edita={edita} novo={novo === "1"} modelo={typeof modelo === "string" ? modelo : undefined} />;
}
