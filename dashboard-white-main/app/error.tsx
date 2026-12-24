"use client";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/surface";

/** Falha nas telas de fora do painel: entrar, convite e documento compartilhado. */
export default function Erro({ retry }: { error: unknown; retry: () => void }) {
  return <main className="mx-auto max-w-3xl px-4 py-12"><Notice tone="error" title="Esta página não carregou" action={<Button onClick={() => retry()}>Tentar de novo</Button>}>Verifique a internet e tente de novo.</Notice></main>;
}
