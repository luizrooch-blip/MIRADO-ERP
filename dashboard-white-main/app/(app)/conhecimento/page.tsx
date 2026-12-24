import type { Metadata } from "next";
import { Conhecimento } from "@/components/telas/conhecimento";
import { arquivos, fontes, opcoesProjeto, podeEditar } from "@/lib/data";

export const metadata: Metadata = { title: "Conhecimento" };
export default async function Page() {
  const [lista, projetos, arqs, edita] = await Promise.all([fontes(), opcoesProjeto(), arquivos(), podeEditar()]);
  return <Conhecimento lista={lista} projetos={projetos} arquivos={arqs} edita={edita} />;
}
