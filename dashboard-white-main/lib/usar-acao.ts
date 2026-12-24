"use client";
import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import type { Resultado } from "@/lib/resultado";

export const SEM_REDE = "Sem conexão. Tente de novo.";
/** Chama o servidor. Se a internet cair, devolve um erro em vez de derrubar a tela. */
export async function tentar<T>(acao: () => Promise<T>): Promise<T | { ok: false; erro: string }> {
  try { return await acao(); } catch (e) { unstable_rethrow(e); return { ok: false, erro: SEM_REDE }; }
}
/** Vai para outra tela carregando tudo de novo: nada da conta ou do espaço anterior fica na página. */
export function irDoZero(para: string) { location.replace(para); return new Promise<never>(() => {}); }

/** Roda uma ação do servidor, mostra o resultado e diz se ainda está rodando. */
export function useAcao() {
  const [pendente, iniciar] = useTransition();
  function rodar<T>(acao: () => Promise<Resultado<T>>, { aviso, depois, falhou }: { aviso?: string; depois?: (valor: T) => void; falhou?: () => void } = {}) {
    iniciar(async () => {
      const r = await tentar(acao);
      if (!r.ok) { toast.error(r.erro); falhou?.(); return; }
      if (aviso) toast(aviso);
      depois?.(r.valor);
    });
  }
  return [pendente, rodar] as const;
}
