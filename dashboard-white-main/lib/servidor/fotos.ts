import "server-only";
import { randomUUID } from "node:crypto";
import { Aviso } from "@/lib/aviso";
import { semRestricao } from "./supabase";

const BALDE = "fotos", LIMITE = 400_000;
// O tipo sai do começo do arquivo, não do que o navegador diz.
const sinais: [string, (b: Buffer) => boolean][] = [
  ["image/webp", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
  ["image/png", (b) => b.toString("latin1", 1, 4) === "PNG" && b[0] === 0x89],
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
];

/** Endereço que a tela usa. Muda a cada foto nova, para o navegador não mostrar a antiga. */
export const enderecoFoto = (caminho: string | null) => { const [dono, foto] = caminho?.split("/") ?? []; return foto ? `/api/foto/${dono}?v=${foto.slice(0, 8)}` : undefined; };

export async function guardarFoto(dono: string, dados: unknown) {
  if (typeof dados !== "string" || dados.length > LIMITE * 1.4) throw new Aviso("Esta imagem é grande demais. Escolha outra.");
  const b = Buffer.from(dados, "base64"), mime = sinais.find(([, bate]) => bate(b))?.[0];
  if (!mime) throw new Aviso("Use uma imagem PNG, JPG ou WebP.");
  if (b.length > LIMITE) throw new Aviso("Esta imagem é grande demais. Escolha outra.");
  const caminho = `${dono}/${randomUUID()}`;
  const { error } = await semRestricao().storage.from(BALDE).upload(caminho, b, { contentType: mime });
  if (error) throw new Error(error.message);
  return caminho;
}
export async function lerFoto(caminho: string) { const { data } = await semRestricao().storage.from(BALDE).download(caminho); return data; }
export async function apagarFoto(caminho: string) { const { error } = await semRestricao().storage.from(BALDE).remove([caminho]); if (error) console.error("Foto não apagada:", error.message); }
