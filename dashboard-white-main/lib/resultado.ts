import "server-only";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { Aviso } from "@/lib/aviso";

export type Resultado<T = void> = { ok: true; valor: T } | { ok: false; erro: string };

/** Roda uma ação e devolve o resultado para a tela. Erros internos viram um texto genérico. */
export async function fazer<T>(f: () => Promise<T>, atualizar = true): Promise<Resultado<T>> {
  try {
    const valor = await f();
    if (atualizar) refresh();
    return { ok: true, valor };
  } catch (e) {
    // Sessão vencida no meio do trabalho: avisa na tela, sem perder o que foi escrito.
    if (/^NEXT_REDIRECT;[^;]*;\/(entrar|verificar)[;?]/.test(String((e as { digest?: string })?.digest))) return { ok: false, erro: "Sua sessão acabou. Entre de novo em outra aba e repita aqui." };
    unstable_rethrow(e);
    if (e instanceof Aviso) return { ok: false, erro: e.message };
    console.error(e instanceof Error ? e.message : "erro");
    return { ok: false, erro: "Não deu certo. Tente de novo." };
  }
}
