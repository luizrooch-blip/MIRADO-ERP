import "server-only";
import { z } from "zod";
import { Aviso } from "@/lib/aviso";

const textos: Record<string, string> = {
  insufficient_credits: "Seus créditos acabaram. Compre mais em Cobrança.",
  last_admin: "O espaço precisa de pelo menos uma pessoa que administra.",
  conflict: "Outra pessoa salvou antes. Copie seu texto e atualize a página.",
  no_seats: "Todos os lugares deste espaço estão ocupados. Avise quem convidou você.",
  invalid_invitation: "Este convite venceu, já foi usado ou é para outro e-mail.",
  no_space: "O espaço para arquivos acabou. Exclua algum para enviar outro.",
  already_has_workspace: "Você já usou seu espaço gratuito. Peça um convite para entrar em outro.",
  not_found: "Este item não existe mais. Atualize a página.",
  forbidden: "Seu papel neste espaço é só de leitura.",
};
export const SUMIU = textos.not_found;

type Resposta<T> = { data: T; error: { message: string; code?: string } | null };
/** Devolve os dados ou lança um erro que a pessoa entende. */
export function certo<T>(r: Resposta<T>): NonNullable<T> {
  if (!r.error) return r.data as NonNullable<T>;
  if (textos[r.error.message]) throw new Aviso(textos[r.error.message]);
  if (r.error.code === "42501") throw new Aviso(textos.forbidden);
  throw new Error(`Banco: ${r.error.code ?? ""} ${r.error.message}`);
}
/** Para alterar ou apagar: se nada mudou, o item sumiu ou a pessoa não pode. */
export function mudou<T>(r: Resposta<T[] | null>) { const v = certo(r); if (!v.length) throw new Aviso(SUMIU); return v; }

// O banco recusa o caractere nulo e emojis cortados ao meio.
export const limpo = (t: string) => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").toWellFormed();
export const uuid = z.uuid("Este item não existe mais. Atualize a página.");
export const eUuid = (v: unknown): v is string => uuid.safeParse(v).success;
export const texto = (campo: string, max: number) => z.string(`Preencha ${campo}.`).overwrite(limpo).trim().min(1, `Preencha ${campo}.`).max(max, `Use até ${max} caracteres em ${campo}.`);
export const livre = (campo: string, max: number) => z.string().overwrite(limpo).trim().max(max, `Use até ${max} caracteres em ${campo}.`);
export const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Complete o e-mail, como nome@empresa.com."));
export const senha = z.string().min(8, "A senha tem pelo menos 8 caracteres.").max(72, "Use até 72 caracteres na senha.");
export function validar<T extends z.ZodType>(forma: T, entrada: unknown): z.output<T> {
  const r = forma.safeParse(entrada);
  if (r.success) return r.data;
  const m = r.error.issues[0]?.message ?? "";
  throw new Aviso(/^(Invalid|Unrecognized|Too)/.test(m) ? "Confira os campos e tente de novo." : m);
}
