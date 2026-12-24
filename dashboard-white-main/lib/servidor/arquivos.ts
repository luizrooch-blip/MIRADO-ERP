import "server-only";
import { Aviso } from "@/lib/aviso";
import type { Anexo, TipoArquivo } from "@/lib/data/tipos";
import { certo, limpo } from "./erros";
import type { Parte } from "./ia";
import { lerSite } from "./site";
import { semRestricao } from "./supabase";

export const BALDE = "arquivos";
const office = "application/vnd.openxmlformats-officedocument.";
const tipos: Record<string, [string, TipoArquivo]> = {
  pdf: ["application/pdf", "pdf"], png: ["image/png", "imagem"], jpg: ["image/jpeg", "imagem"], jpeg: ["image/jpeg", "imagem"], webp: ["image/webp", "imagem"], gif: ["image/gif", "imagem"],
  mp3: ["audio/mpeg", "audio"], m4a: ["audio/mp4", "audio"], wav: ["audio/wav", "audio"], ogg: ["audio/ogg", "audio"], webm: ["audio/webm", "audio"],
  txt: ["text/plain", "documento"], md: ["text/markdown", "documento"], csv: ["text/csv", "planilha"],
  doc: ["application/msword", "outro"], docx: [`${office}wordprocessingml.document`, "outro"], xls: ["application/vnd.ms-excel", "planilha"], xlsx: [`${office}spreadsheetml.sheet`, "planilha"], ppt: ["application/vnd.ms-powerpoint", "outro"], pptx: [`${office}presentationml.presentation`, "outro"],
};
/** O tipo sai da extensão, não do que o navegador diz. */
export function tipoDoNome(nome: string): { mime: string; tipo: TipoArquivo } {
  const t = tipos[nome.split(".").pop()?.toLowerCase() ?? ""];
  if (!t) throw new Aviso(`“${nome.slice(0, 60)}” é de um tipo que não aceitamos. Use PDF, imagem, áudio, texto ou arquivos do Office.`);
  // "documento" é o que se edita no app; um .txt enviado é só um arquivo.
  return { mime: t[0], tipo: t[1] === "documento" ? "outro" : t[1] };
}

type Linha = { id: string; name: string; mime: string; kind: string; size_bytes: number; storage_path: string | null };
const colunas = "id,name,mime,kind,size_bytes,storage_path";

/** Transforma um arquivo no que a IA consegue ler. Nulo se ela não lê esse tipo. */
async function parte(f: Linha): Promise<Parte | null> {
  const db = semRestricao();
  if (f.kind === "documento") {
    const { data } = await db.from("documents").select("body").eq("id", f.id).maybeSingle();
    return data?.body ? { type: "text", text: `<fonte nome="${f.name}">\n${data.body.slice(0, 30_000)}\n</fonte>` } : null;
  }
  const leio = /^(application\/pdf|image\/(png|jpeg|webp|gif)|text\/)/.test(f.mime);
  if (!leio || !f.storage_path || f.size_bytes > 5 * 1024 ** 2) return null;
  const { data } = await db.storage.from(BALDE).download(f.storage_path);
  if (!data) return null;
  if (f.mime.startsWith("text/")) return { type: "text", text: `<fonte nome="${f.name}">\n${(await data.text()).slice(0, 30_000)}\n</fonte>` };
  const base = Buffer.from(await data.arrayBuffer()).toString("base64");
  if (f.mime === "application/pdf") return { type: "document", title: f.name, source: { type: "base64", media_type: "application/pdf", data: base } };
  return { type: "image", source: { type: "base64", media_type: f.mime as "image/png", data: base } };
}

export async function lerAnexos(ws: string, anexos: Anexo[]): Promise<Parte[]> {
  const ids = anexos.flatMap((a) => (a.id ? [a.id] : []));
  const linhas = ids.length ? (certo(await semRestricao().from("files").select(colunas).eq("workspace_id", ws).in("id", ids)) as Linha[]) : [];
  const partes = await Promise.all(anexos.map(async (a): Promise<Parte> => {
    const f = linhas.find((l) => l.id === a.id);
    try {
      const p = a.tipo === "link" ? ({ type: "text", text: `<fonte endereco="${a.nome}">\n${await lerSite(a.nome, 12_000)}\n</fonte>` } as const) : f ? await parte(f) : null;
      if (p) return p;
    } catch {}
    return { type: "text", text: `[Anexo que não deu para ler: ${a.nome}]` };
  }));
  return partes;
}

/** O texto de um PDF. Nulo se as páginas são só imagem. */
async function textoDoPdf(f: Linha) {
  if (!f.storage_path) return null;
  if (f.size_bytes > 10 * 1024 ** 2) throw new Aviso("Para virar fonte, o PDF pode ter até 10 MB.");
  const { data } = await semRestricao().storage.from(BALDE).download(f.storage_path);
  if (!data) return null;
  const { extractText, getDocumentProxy } = await import("unpdf");
  let relogio: NodeJS.Timeout | undefined;
  try {
    const demora = new Promise<never>((_, nao) => { relogio = setTimeout(() => nao(new Aviso("Este PDF demorou demais para ser lido. Tente um menor.")), 20_000); });
    const ler = async () => {
      const doc = await getDocumentProxy(new Uint8Array(await data.arrayBuffer()));
      try { if (doc.numPages > 200) throw new Aviso("Para virar fonte, o PDF pode ter até 200 páginas."); return (await extractText(doc, { mergePages: true })).text; } finally { await doc.loadingTask.destroy(); }
    };
    return limpo(await Promise.race([ler(), demora])).trim().slice(0, 30_000) || null;
  } catch (e) { if (e instanceof Aviso) throw e; throw new Aviso("Não deu para abrir este PDF. Ele pode ter senha ou estar com defeito."); }
  finally { clearTimeout(relogio); }
}
/** O texto de um arquivo, para usar como fonte. Nulo se não dá para ler. */
export async function textoDoArquivo(ws: string, id: string) {
  const f = certo(await semRestricao().from("files").select(colunas).eq("workspace_id", ws).eq("id", id).maybeSingle()) as Linha | null;
  if (!f) throw new Aviso("Este arquivo não existe mais.");
  const pdf = f.mime === "application/pdf";
  const p = !pdf && (f.kind === "documento" || f.mime.startsWith("text/")) ? await parte(f) : null;
  return { nome: f.name, pdf, texto: pdf ? await textoDoPdf(f) : p?.type === "text" ? limpo(p.text) : null };
}

/** Apaga linhas e arquivos guardados. Quem chama já conferiu a permissão. */
export async function apagarArquivos(ws: string, ids: string[]) {
  const db = semRestricao();
  const l = certo(await db.from("files").delete().eq("workspace_id", ws).in("id", ids).select("storage_path")) as { storage_path: string | null }[];
  const caminhos = l.flatMap((x) => x.storage_path ?? []);
  for (let i = 0; i < caminhos.length; i += 100) await db.storage.from(BALDE).remove(caminhos.slice(i, i + 100));
  return l.length;
}
