import type { Metadata } from "next";
import { Suspense } from "react";
import { Formulario } from "../formulario";

export const metadata: Metadata = { title: "Entrar" };
async function Com({ q }: { q: PageProps<"/entrar">["searchParams"] }) {
  const { voltar, erro } = await q;
  return <Formulario tipo="entrar" voltar={typeof voltar === "string" ? voltar : undefined} linkVencido={erro === "link"} />;
}
export default function Page({ searchParams }: PageProps<"/entrar">) { return <Suspense fallback={<Formulario tipo="entrar" provisorio />}><Com q={searchParams} /></Suspense>; }
