import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/surface";
import { confirmarLink } from "@/lib/acesso";

export const metadata: Metadata = { title: "Confirmar", referrer: "no-referrer", robots: { index: false } };
const textos: Record<string, [string, string, string]> = {
  recovery: ["Criar uma senha nova", "Clique para continuar. O link vale uma vez só.", "Continuar"],
  email_change: ["Confirmar a troca de e-mail", "Clique para confirmar que este e-mail é seu.", "Confirmar e-mail"],
};
async function Confirmar({ q }: { q: PageProps<"/auth/confirmar">["searchParams"] }) {
  const p = await q, v = (c: string) => (typeof p[c] === "string" ? p[c] : "");
  const [titulo, nota, botao] = textos[v("type")] ?? ["Confirmar seu e-mail", "Falta só um clique.", "Confirmar e-mail"];
  return (
    <form action={confirmarLink}>
      <h1 className="wide text-xl font-semibold">{titulo}</h1>
      <p className="mt-1 mb-6 text-text-muted">{nota}</p>
      {["token_hash", "type", "destino"].map((c) => <input key={c} type="hidden" name={c} value={v(c)} />)}
      <Button type="submit" variant="primary" size="lg">{botao}</Button>
    </form>
  );
}
export default function Page({ searchParams }: PageProps<"/auth/confirmar">) { return <Suspense fallback={<Skeleton className="h-32" />}><Confirmar q={searchParams} /></Suspense>; }
