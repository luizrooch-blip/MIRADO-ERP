import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/surface";
import { caminhoSeguro } from "@/lib/caminho";
import { amb } from "@/lib/servidor/ambiente";
import { quem } from "@/lib/servidor/sessao";
import { Verificar } from "./verificar";

export const metadata: Metadata = { title: "Verificar" };
async function Com({ q }: { q: PageProps<"/verificar">["searchParams"] }) {
  const { voltar } = await q, p = await quem(), volta = typeof voltar === "string" ? voltar : undefined;
  if (!p) redirect("/entrar");
  if (!p.falta) redirect(caminhoSeguro(volta, amb.site));
  return <Verificar voltar={volta} />;
}
export default function Page({ searchParams }: PageProps<"/verificar">) { return <Suspense fallback={<Skeleton className="h-48" />}><Com q={searchParams} /></Suspense>; }
