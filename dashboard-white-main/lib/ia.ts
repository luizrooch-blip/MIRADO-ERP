// A parte da IA que o navegador pode ver. O resto fica em lib/servidor/ia.ts.
export const acoesTexto = ["continuar", "resumir", "reescrever", "traduzir"] as const;
export type AcaoTexto = (typeof acoesTexto)[number];
export const idiomas = { ingles: "Inglês", espanhol: "Espanhol", frances: "Francês", italiano: "Italiano", alemao: "Alemão", portugues: "Português" } as const;
export type IdiomaTexto = keyof typeof idiomas;
export const eIdioma = (v: unknown): v is IdiomaTexto => typeof v === "string" && Object.hasOwn(idiomas, v);
export const MAX_AJUDA = 20_000;
