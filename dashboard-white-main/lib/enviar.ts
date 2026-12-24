import { concluirEnvio, prepararEnvio } from "@/lib/acoes";
import { LIMITE_ARQUIVO, type Anexo } from "@/lib/data/tipos";

/** Envia do navegador direto para o armazenamento. Lança um erro com texto para a pessoa. */
export async function enviarArquivos(lista: File[], projetoId?: string): Promise<Anexo[]> {
  if (lista.some((f) => f.size > LIMITE_ARQUIVO)) throw new Error("Cada arquivo pode ter até 25 MB.");
  const p = await prepararEnvio(lista.map((f) => ({ nome: f.name, tamanho: f.size })), projetoId);
  if (!p.ok) throw new Error(p.erro);
  await Promise.all(p.valor.map((l, i) => fetch(l.url, { method: "PUT", headers: { "content-type": l.mime }, body: lista[i] }).catch(() => null)));
  const c = await concluirEnvio(p.valor.map((l) => l.id));
  if (!c.ok) throw new Error(c.erro);
  return p.valor.map((l, i) => ({ id: l.id, nome: lista[i].name, tipo: l.tipo === "imagem" ? "imagem" : "arquivo" }));
}
export const ACEITOS = ".pdf,.png,.jpg,.jpeg,.webp,.gif,.mp3,.m4a,.wav,.ogg,.webm,.txt,.md,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx";
