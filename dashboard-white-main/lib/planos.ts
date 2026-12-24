// Preços provisórios: os definitivos saem na Etapa 10.
export type PlanoId = "gratis" | "estudio";
const GB = 1024 ** 3;
export const planos: Record<PlanoId, { nome: string; centavos: number; creditos: number; lugares: number; espaco: number }> = {
  gratis: { nome: "Grátis", centavos: 0, creditos: 500, lugares: 1, espaco: GB },
  estudio: { nome: "Estúdio", centavos: 8900, creditos: 12000, lugares: 5, espaco: 5 * GB },
};
export const pacotes = [{ creditos: 2000, centavos: 1900 }, { creditos: 5000, centavos: 3900 }, { creditos: 10000, centavos: 6900 }];
