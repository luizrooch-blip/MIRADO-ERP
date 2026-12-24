import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { amb } from "@/lib/servidor/ambiente";
import { soApaga } from "@/lib/servidor/supabase";

const livres = ["/entrar", "/criar-conta", "/esqueci", "/auth", "/convite", "/compartilhado", "/privacidade"];
const bate = (caminho: string, lista: string[]) => lista.some((l) => caminho === l || caminho.startsWith(`${l}/`));

// Renova a sessão e manda quem não entrou para /entrar. Quem decide o acesso a cada dado é lib/servidor/sessao.ts e o banco.
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // A tela que a pessoa pediu: para voltar a ela depois de entrar.
  const seguir = () => { const headers = new Headers(req.headers); headers.set("x-caminho", pathname + search); return NextResponse.next({ request: { headers } }); };
  let res = seguir();
  const sb = createServerClient(amb.supabaseUrl, amb.supabaseChave, {
    cookieOptions: { httpOnly: true, secure: amb.site.startsWith("https"), sameSite: "lax", path: "/" },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista, cabecalhos) => {
        lista.forEach(({ name, value }) => req.cookies.set(name, value));
        res = seguir();
        if (soApaga(lista)) return; // ver lib/servidor/supabase.ts
        lista.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        Object.entries(cabecalhos ?? {}).forEach(([k, v]) => res.headers.set(k, v));
      },
    },
  });
  const { data } = await sb.auth.getClaims();
  const ir = (para: string) => {
    const r = NextResponse.redirect(new URL(para, amb.site));
    res.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  // Ação sem login segue: a própria ação confere a sessão e avisa na tela.
  if (!data?.claims && !req.headers.has("next-action") && !pathname.startsWith("/api/") && !bate(pathname, livres)) return ir(`/entrar${pathname === "/" ? "" : `?voltar=${encodeURIComponent(pathname + search)}`}`);
  // Aqui confere a sessão de verdade: uma sessão encerrada ficaria indo e voltando entre "/" e "/entrar".
  if (data?.claims && bate(pathname, ["/entrar", "/criar-conta", "/esqueci"]) && (await sb.auth.getUser()).data.user) return ir("/");
  return res;
}

export const config = { matcher: ["/((?!_next/|api/tarefas|api/webhooks|favicon.ico|.*\\.(?:svg|png|jpg|webp|ico|woff2)$).*)"] };
