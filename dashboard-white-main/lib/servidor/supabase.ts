import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { amb } from "./ambiente";
import type { Database } from "./banco"; // gerado: npm run tipos

// O navegador nunca fala com o banco: por isso o cookie pode ser httpOnly.
export const opcoesCookie = () => ({ httpOnly: true, secure: amb.site.startsWith("https"), sameSite: "lax" as const, path: "/" });

type Biscoito = { name: string; value: string };
/**
 * A biblioteca quer só apagar a sessão? Isso fica para quem sai de propósito. Um pedido atrasado, ainda com a sessão
 * antiga, apagaria a nova logo depois de trocar a senha. Uma sessão morta que fica no navegador não dá acesso a nada.
 */
export const soApaga = (lista: Biscoito[]) => lista.every((c) => !c.value);

/** Cliente da pessoa logada: o banco aplica as regras de acesso dela. Com `sair`, pode apagar a sessão. */
export async function comoPessoa({ sair = false } = {}) {
  const c = await cookies();
  return createServerClient<Database>(amb.supabaseUrl, amb.supabaseChave, {
    cookieOptions: opcoesCookie(),
    cookies: {
      getAll: () => c.getAll(),
      // Telas não podem gravar cookies; quem renova a sessão nelas é o proxy.ts.
      setAll: (lista) => { if (!sair && soApaga(lista)) return; try { lista.forEach(({ name, value, options }) => c.set(name, value, options)); } catch {} },
    },
  });
}

/** Cliente que não mexe nos cookies: para conferir a senha sem trocar a sessão de quem está usando. */
export const avulso = () => createClient<Database>(amb.supabaseUrl, amb.supabaseChave, { auth: { persistSession: false, autoRefreshToken: false } });

/** Cliente sem restrições. Só use depois de conferir quem pede e o que pode. */
export const semRestricao = () => createClient<Database>(amb.supabaseUrl, amb.supabaseSecreta, { auth: { persistSession: false, autoRefreshToken: false } });
