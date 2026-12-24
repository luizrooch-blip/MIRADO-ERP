import type { Metadata } from "next";
import { Imagens } from "@/components/telas/imagens";
import { imagens, opcoesProjeto, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Imagens" };
export default async function Page() {
  const [lista, projetos, edita] = await Promise.all([imagens(), opcoesProjeto(), podeEditar()]);
  return <Imagens lista={lista} projetos={projetos} edita={edita} />;
}
