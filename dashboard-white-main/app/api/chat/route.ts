import { Aviso, prepararResposta } from "@/lib/data";
import { responder } from "@/lib/servidor/ia";

export const maxDuration = 300;
export async function POST(req: Request) {
  const e = await req.json().catch(() => null);
  if (typeof e?.conversa !== "string" || typeof e?.respostaId !== "string") return Response.json({ erro: "Pedido incompleto." }, { status: 400 });
  let pronto: Awaited<ReturnType<typeof prepararResposta>>;
  try {
    pronto = await prepararResposta(e.conversa, e);
  } catch (erro) {
    if (erro instanceof Aviso) return Response.json({ erro: erro.message }, { status: 402 });
    if (String((erro as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) return Response.json({ erro: "Sua sessão acabou. Entre de novo." }, { status: 401 });
    console.error("Conversa:", erro instanceof Error ? erro.message : "erro");
    return Response.json({ erro: "A resposta não chegou. Tente de novo." }, { status: 500 });
  }
  const { guardar, desistir, ...resto } = pronto;
  const parar = new AbortController(), enc = new TextEncoder();
  req.signal.addEventListener("abort", () => parar.abort());
  let tudo = "", fechou = false;
  // Termina uma vez só: com texto, guarda; sem texto, devolve os créditos.
  const fim = async (interrompida: boolean) => { if (fechou) return; fechou = true; await (tudo.trim() ? guardar(tudo, interrompida) : desistir()); };
  const partes = responder({ ...resto, sinal: parar.signal });
  try {
    // Espera o primeiro pedaço: um erro da IA logo de cara ainda vira um aviso claro.
    const primeira = await partes.next();
    if (primeira.done) { await fim(true); return Response.json({ erro: "A resposta não chegou. Tente de novo." }, { status: 500 }); }
    tudo = primeira.value;
  } catch (erro) {
    await fim(true);
    if (!(erro instanceof Aviso)) console.error("IA:", erro instanceof Error ? erro.message : "erro");
    return Response.json({ erro: erro instanceof Aviso ? erro.message : "A resposta não chegou. Tente de novo." }, { status: 502 });
  }
  const saida = new ReadableStream<Uint8Array>({
    async start(c) {
      c.enqueue(enc.encode(tudo));
      try {
        for await (const parte of partes) {
          if (parar.signal.aborted) break;
          tudo += parte;
          c.enqueue(enc.encode(parte));
        }
        await fim(parar.signal.aborted);
        c.close();
      } catch (erro) {
        await fim(true);
        if (!parar.signal.aborted) { console.error("IA:", erro instanceof Error ? erro.message : "erro"); try { c.error(new Error("interrompida")); } catch {} }
      }
    },
    cancel: async () => { parar.abort(); await fim(true); },
  });
  return new Response(saida, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
