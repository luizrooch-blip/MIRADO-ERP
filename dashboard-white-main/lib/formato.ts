const letras = (t: string) => Array.from(new Intl.Segmenter("pt-BR", { granularity: "grapheme" }).segment(t), (x) => x.segment);
/** Corta sem partir emojis. */
export const cortar = (t: string, max: number) => { const l = letras(t); return l.length > max ? `${l.slice(0, max - 1).join("").trimEnd()}…` : t; };
export const iniciais = (nome: string) => { const p = nome.trim().split(/\s+/); return [p[0], ...(p.length > 1 ? [p[p.length - 1]] : [])].map((x) => letras(x)[0] ?? "").join("").toUpperCase(); };
export const numero = (v: number) => new Intl.NumberFormat("pt-BR").format(v);
export const reais = (centavos: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centavos / 100);
export const contar = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;
const TZ = "America/Sao_Paulo";
export const data = (em: number) => new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: TZ }).format(em);

export function tamanho(bytes: number) {
  if (bytes >= 1024 ** 3) return `${numero(Math.round(bytes / 1024 ** 3 * 10) / 10)} GB`;
  if (bytes >= 1024 ** 2) return `${numero(Math.round(bytes / 1024 ** 2 * 10) / 10)} MB`;
  return `${numero(Math.max(1, Math.round(bytes / 1024)))} KB`;
}

const dia = (em: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(em);
const diasAtras = (em: number) => Math.round((Date.parse(dia(Date.now())) - Date.parse(dia(em))) / 86_400_000);

export function quando(em: number) {
  const min = Math.floor((Date.now() - em) / 60_000), dias = diasAtras(em);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  if (dias === 0) return `há ${Math.floor(min / 60)} h`;
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: TZ }).format(em).replace(" de ", " ").replace(".", "");
}

export function grupoDoDia(em: number) {
  const d = diasAtras(em);
  return d <= 0 ? "Hoje" : d === 1 ? "Ontem" : d < 7 ? "Últimos 7 dias" : "Mais antigas";
}

/** Dia da semana (segunda = 0) e hora no fuso do espaço. */
export function agoraLocal() {
  const p = new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", hourCycle: "h23", timeZone: TZ }).formatToParts(Date.now());
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return { dia: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(v("weekday")), hora: Number(v("hour")) };
}
export const saudacao = () => { const { hora } = agoraLocal(); return hora < 5 ? "Boa noite" : hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite"; };
export const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const contem = (texto: string, busca: string) => semAcento(texto).includes(semAcento(busca.trim()));
