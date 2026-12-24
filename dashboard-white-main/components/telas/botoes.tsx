"use client";
import { Download } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/overlay";
import { assinar, cancelarPlano, comprarCreditos, gerirCartao } from "@/lib/pagar";
import { tentar, useAcao } from "@/lib/usar-acao";

/** Leva para a página de pagamento do Stripe. O cartão nunca passa por aqui. */
export function Pagar({ creditos, cartao, children, variant }: { creditos?: number; cartao?: boolean; children: React.ReactNode; variant?: "primary" | "secondary" }) {
  const [pendente, iniciar] = useTransition();
  return <Button variant={variant} loading={pendente} onClick={() => iniciar(async () => {
    const r = await tentar(() => cartao ? gerirCartao() : creditos ? comprarCreditos(creditos) : assinar());
    if (r.ok) location.assign(r.valor); else toast.error(r.erro);
  })}>{children}</Button>;
}
export function CancelarPlano() {
  const [open, setOpen] = useState(false), [, rodar] = useAcao();
  return <><Button variant="ghost" onClick={() => setOpen(true)}>Cancelar plano</Button><Confirm open={open} onOpenChange={setOpen} title="Cancelar o plano?" note="Você usa tudo até o fim do período já pago. Depois, o espaço volta para o plano Grátis." action="Cancelar plano" onConfirm={() => rodar(() => cancelarPlano(), { aviso: "Plano cancelado" })} /></>;
}

export function ExportarCSV({ linhas }: { linhas: (string | number)[][] }) {
  return <Button onClick={() => {
    // Ponto e vírgula e BOM: é como o Excel em português abre direito.
    const csv = "﻿" + linhas.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: "uso.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }}><Download />Exportar CSV</Button>;
}
