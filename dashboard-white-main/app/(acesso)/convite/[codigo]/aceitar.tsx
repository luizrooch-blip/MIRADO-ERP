"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { aceitarConvite, sair as sairDaConta } from "@/lib/acesso";
import { irDoZero, tentar } from "@/lib/usar-acao";

export function Aceitar({ codigo, sair }: { codigo?: string; sair?: boolean }) {
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  return (
    <>
      <Button variant="primary" size="lg" loading={pendente} onClick={() => iniciar(async () => { const r = await tentar<Awaited<ReturnType<typeof sairDaConta | typeof aceitarConvite>>>(() => sair ? sairDaConta() : aceitarConvite(codigo!)); if (!r.ok) setErro(r.erro); else await irDoZero(sair ? location.pathname : "/"); })}>{sair ? "Sair desta conta" : "Aceitar convite"}</Button>
      {erro && <p role="alert" className="mt-4 font-medium text-danger">{erro}</p>}
    </>
  );
}
