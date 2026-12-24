import { fotoDe } from "@/lib/data";
import { lerFoto } from "@/lib/servidor/fotos";

export async function GET(_: Request, { params }: RouteContext<"/api/foto/[id]">) {
  const caminho = await fotoDe((await params).id), foto = caminho && (await lerFoto(caminho));
  return foto ? new Response(foto, { headers: { "content-type": foto.type, "cache-control": "private, max-age=86400" } }) : new Response(null, { status: 404 });
}
