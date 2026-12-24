import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjetoAberto } from "@/components/telas/projeto";
import { podeEditar, projeto } from "@/lib/data";

export const metadata: Metadata = { title: "Projeto" };
export default async function Page({ params }: PageProps<"/projetos/[id]">) {
  const [p, edita] = await Promise.all([projeto((await params).id), podeEditar()]);
  if (!p) notFound();
  return <ProjetoAberto key={p.id} p={p} edita={edita} />;
}
