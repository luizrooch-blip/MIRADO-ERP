import type { Metadata } from "next";
import { NovaConversa } from "@/components/conversa/nova";
import { opcoesProjeto, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Conversas" };
export default async function Page({ searchParams }: PageProps<"/conversas">) {
  const { projeto } = await searchParams;
  const [lista, edita] = await Promise.all([opcoesProjeto(), podeEditar()]);
  const escolhido = lista.find((x) => x.id === projeto && !x.arquivado);
  return <NovaConversa key={escolhido?.id} projeto={escolhido} edita={edita} />;
}
