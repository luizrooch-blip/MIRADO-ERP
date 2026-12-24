import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { Notice, Skeleton } from "@/components/ui/surface";
import { documentoPublico } from "@/lib/data";

export const metadata: Metadata = { title: "Documento compartilhado", referrer: "no-referrer", robots: { index: false, follow: false } };

async function Documento({ params }: { params: PageProps<"/compartilhado/[codigo]">["params"] }) {
  await connection();
  const d = await documentoPublico((await params).codigo);
  if (!d) return <Notice title="Este link não vale mais">Quem compartilhou desligou o link, ou o endereço está incompleto. Peça outro a essa pessoa.</Notice>;
  return (
    <article className="vidro rounded-lg p-6 sm:p-12">
      <h1 className="wide mb-6 text-xl font-semibold wrap-anywhere sm:text-display">{d.titulo}</h1>
      <div className="text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">{d.texto || "Este documento está em branco."}</div>
    </article>
  );
}
/** Página aberta a quem tem o link. Só mostra o documento: nada do espaço nem de quem escreveu. */
export default function Page({ params }: PageProps<"/compartilhado/[codigo]">) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      <Suspense fallback={<Skeleton className="h-64 rounded-lg" />}><Documento params={params} /></Suspense>
      <p className="mt-6 text-center text-text-muted">Feito no <Link href="/" className="underline underline-offset-4">Dashboard White</Link></p>
    </main>
  );
}
