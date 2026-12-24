import "server-only";
import { semRestricao } from "./supabase";

/** Cria uma notificação. Com a mesma chave, a pessoa recebe uma vez só. */
export async function avisar(ws: string, pessoas: string[], a: { titulo: string; texto: string; href: string; chave?: string }) {
  if (!pessoas.length) return;
  const { error } = await semRestricao().from("notifications").upsert(pessoas.map((user_id) => ({ workspace_id: ws, user_id, title: a.titulo, body: a.texto, href: a.href, dedupe_key: a.chave ?? null })), { onConflict: "user_id,dedupe_key", ignoreDuplicates: true });
  if (error) console.error("Notificação não criada:", error.code);
}
export async function admins(ws: string, pref?: "creditos") {
  const { data } = await semRestricao().from("memberships").select("user_id, p:profiles(notify)").eq("workspace_id", ws).eq("role", "admin");
  return ((data ?? []) as unknown as { user_id: string; p: { notify: Record<string, boolean> } }[]).filter((m) => !pref || m.p.notify[pref]).map((m) => m.user_id);
}
