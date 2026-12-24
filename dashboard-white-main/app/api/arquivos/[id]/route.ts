import { linkDoArquivo } from "@/lib/data";

export async function GET(_: Request, { params }: RouteContext<"/api/arquivos/[id]">) {
  const url = await linkDoArquivo((await params).id);
  return url ? new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store", "referrer-policy": "no-referrer" } }) : new Response("Arquivo não encontrado.", { status: 404 });
}
