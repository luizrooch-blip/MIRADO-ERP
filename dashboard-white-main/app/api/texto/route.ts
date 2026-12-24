import { Aviso, cobrarTexto, contextoDoDocumento } from "@/lib/data";
import { acoesTexto, eIdioma, MAX_AJUDA } from "@/lib/ia";
import { ajudarTexto } from "@/lib/servidor/ia";

export const maxDuration = 120;
export async function POST(req: Request) {
  const e = await req.json().catch(() => null);
  if (!acoesTexto.includes(e?.acao) || typeof e?.texto !== "string" || !e.texto.trim()) return Response.json({ erro: "Escreva algo antes de pedir ajuda." }, { status: 400 });
  if (e.texto.length > MAX_AJUDA) return Response.json({ erro: "É texto demais de uma vez. Marque um trecho menor." }, { status: 400 });
  let c: Awaited<ReturnType<typeof cobrarTexto>> | undefined;
  try {
    const fontes = await contextoDoDocumento(e.documento);
    c = await cobrarTexto();
    return Response.json({ texto: await ajudarTexto(e.acao, e.texto, req.signal, { fontes, idioma: eIdioma(e.idioma) ? e.idioma : undefined }) });
  } catch (erro) {
    await c?.devolver();
    if (erro instanceof Aviso) return Response.json({ erro: erro.message }, { status: 402 });
    if (String((erro as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) return Response.json({ erro: "Sua sessão acabou. Entre de novo." }, { status: 401 });
    console.error("Texto:", erro instanceof Error ? erro.message : "erro");
    return Response.json({ erro: "Não deu certo. Tente de novo." }, { status: 500 });
  }
}
