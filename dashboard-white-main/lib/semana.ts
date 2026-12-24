export const dias = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"] as const;
export const diasCurtos = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"] as const;
export const FAIXA = 2; // horas por coluna

export type Semana = number[][]; // [dia][faixa de 2 horas]

export const faixa = (i: number) => `${i * FAIXA}h às ${(i + 1) * FAIXA}h`;

export function pico(semana: Semana) {
  let melhor = { dia: 0, hora: 0, valor: 0 };
  semana.forEach((linha, dia) => linha.forEach((valor, hora) => { if (valor > melhor.valor) melhor = { dia, hora, valor }; }));
  return melhor;
}

/** O título do painel é o que os dados mostram. */
export function manchete(semana: Semana) {
  const p = pico(semana);
  if (p.valor === 0) return "Sua semana começa aqui.";
  return `Você cria mais ${p.dia >= 5 ? "aos" : "às"} ${dias[p.dia]}s, das ${faixa(p.hora)}.`;
}
