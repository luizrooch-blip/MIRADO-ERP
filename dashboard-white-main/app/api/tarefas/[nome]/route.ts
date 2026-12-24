import { createHash, timingSafeEqual } from "node:crypto";
import { amb } from "@/lib/servidor/ambiente";
import { tarefas } from "@/lib/servidor/tarefas";
import { semRestricao } from "@/lib/servidor/supabase";

const hash = (s: string) => createHash("sha256").update(s).digest();
export async function GET(req: Request, { params }: RouteContext<"/api/tarefas/[nome]">) {
  if (!amb.cron || !timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${amb.cron}`))) return new Response("não autorizado", { status: 401 });
  const { nome } = await params;
  if (!Object.hasOwn(tarefas, nome)) return new Response("não existe", { status: 404 });
  let ok = true, detalhe: string;
  try { detalhe = await tarefas[nome](); } catch (e) { ok = false; detalhe = e instanceof Error ? e.message : "erro"; console.error("Tarefa", nome, detalhe); }
  await semRestricao().from("job_runs").insert({ job: nome, ok, detail: detalhe.slice(0, 500) });
  return Response.json({ ok, detalhe: ok ? detalhe : "erro" }, { status: ok ? 200 : 500 });
}
