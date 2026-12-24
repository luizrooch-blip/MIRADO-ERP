import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Editor } from "@/components/telas/documento";
import { documento, fontes, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Documento" };
export default async function Page({ params }: PageProps<"/documentos/[id]">) {
  const [d, lista, edita] = await Promise.all([documento((await params).id), fontes(), podeEditar()]);
  if (!d) notFound();
  return <Editor key={d.id} d={d} fontes={lista} edita={edita} />;
}
