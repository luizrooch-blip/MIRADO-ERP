/** Marcas do eixo em números redondos: 0, 10, 20, 30. */
export function marcas(max: number) {
  const bruto = Math.max(1, max) / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, [1, 2, 5, 10].map((m) => m * base).find((s) => s >= bruto) ?? base * 10);
  return Array.from({ length: Math.ceil(max / passo) + 1 }, (_, i) => i * passo);
}
