import type { Metadata } from "next";
import { Suspense } from "react";
import { Formulario } from "../formulario";

export const metadata: Metadata = { title: "Criar conta" };
async function Com({ q }: { q: PageProps<"/criar-conta">["searchParams"] }) {
  const { voltar, erro } = await q;
  return <Formulario tipo="criar" voltar={typeof voltar === "string" ? voltar : undefined} linkVencido={erro === "link"} />;
}
export default function Page({ searchParams }: PageProps<"/criar-conta">) { return <Suspense fallback={<Formulario tipo="criar" provisorio />}><Com q={searchParams} /></Suspense>; }
