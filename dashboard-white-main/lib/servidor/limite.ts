import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { Aviso } from "@/lib/aviso";
import { certo } from "./erros";
import { semRestricao } from "./supabase";

/** Trava de repetição. A chave vai embaralhada: nenhum e-mail ou endereço fica guardado. */
export async function limitar(chave: string, max: number, segundos: number) {
  const p_key = createHash("sha256").update(chave).digest("hex");
  if (!certo(await semRestricao().rpc("check_rate", { p_key, p_max: max, p_seconds: segundos }))) throw new Aviso("Muitas tentativas seguidas. Espere um pouco e tente de novo.");
}
export const ip = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "local";
