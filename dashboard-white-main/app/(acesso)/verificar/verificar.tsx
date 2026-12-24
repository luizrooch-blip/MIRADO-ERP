"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { sair, verificarCodigo } from "@/lib/acesso";
import { irDoZero, tentar } from "@/lib/usar-acao";

export function Verificar({ voltar }: { voltar?: string }) {
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  return (
    <>
      <h1 className="wide text-xl font-semibold">Digite o código</h1>
      <p className="mt-1 mb-6 text-text-muted">Abra o aplicativo de códigos no celular e copie os 6 números do Dashboard White.</p>
      <form method="post" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const codigo = String(new FormData(e.currentTarget).get("codigo")); setErro(""); iniciar(async () => { const r = await tentar(() => verificarCodigo({ codigo, voltar })); if (r.ok) await irDoZero(r.valor); else setErro(r.erro); }); }}>
        <Input label="Código" name="codigo" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} error={erro || undefined} />
        <Button type="submit" variant="primary" size="lg" loading={pendente}>Entrar</Button>
      </form>
      <p className="mt-6 text-text-muted">Perdeu o celular? Use a chave que você guardou ao ligar a verificação para cadastrar outro.</p>
      <p className="mt-4"><button type="button" className="font-semibold underline underline-offset-4" onClick={() => iniciar(async () => { const r = await tentar(sair); if (r.ok) await irDoZero("/entrar"); else setErro(r.erro); })}>Entrar com outra conta</button></p>
    </>
  );
}
