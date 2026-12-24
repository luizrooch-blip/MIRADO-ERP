import "server-only";
import { Resend } from "resend";
import { amb } from "./ambiente";
import { certo } from "./erros";
import { semRestricao } from "./supabase";

type Linha = { id: string; to_email: string; subject: string; html: string; attempts: number };
const limpo = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function corpo(titulo: string, texto: string, botao?: { texto: string; href: string }) {
  return `<div style="font-family:Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:32px 16px;color:#1a1a1a"><h1 style="font-size:22px;margin:0 0 12px">${limpo(titulo)}</h1><p style="font-size:16px;line-height:1.5;margin:0 0 24px;white-space:pre-line">${limpo(texto)}</p>${botao ? `<a href="${limpo(botao.href)}" style="display:inline-block;background:#1a1a1a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:bold">${limpo(botao.texto)}</a>` : ""}</div>`;
}

async function entregar(l: Linha) {
  if (amb.resend) {
    const { error } = await new Resend(amb.resend).emails.send({ from: amb.remetente, to: l.to_email, subject: l.subject, html: l.html }, { idempotencyKey: l.id });
    if (error) throw new Error(error.message);
  } else if (amb.mailpit) {
    const [, nome, de] = amb.remetente.match(/^(.*)<(.+)>$/) ?? [, "", amb.remetente];
    const r = await fetch(`${amb.mailpit}/api/v1/send`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ From: { Email: de, Name: nome?.trim() }, To: [{ Email: l.to_email }], Subject: l.subject, HTML: l.html }) });
    if (!r.ok) throw new Error(`Mailpit ${r.status}`);
  } else throw new Error("E-mail não configurado");
}

async function tentar(l: Linha) {
  const db = semRestricao();
  try {
    await entregar(l);
    // Depois de enviado, o texto sai do banco: ele pode ter um link de convite.
    await db.from("email_outbox").update({ status: "enviado", html: "", attempts: l.attempts + 1, last_error: null }).eq("id", l.id);
    return true;
  } catch (e) {
    const n = l.attempts + 1;
    await db.from("email_outbox").update({ status: n >= 5 ? "falhou" : "pendente", attempts: n, last_error: String(e instanceof Error ? e.message : e).slice(0, 300) }).eq("id", l.id);
    return false;
  }
}

/** Guarda e tenta enviar já. Se falhar, a tarefa diária tenta de novo. Diz se saiu agora. */
export async function enviarEmail(e: { para: string; assunto: string; titulo: string; texto: string; botao?: { texto: string; href: string }; chave?: string }) {
  const r = await semRestricao().from("email_outbox").insert({ dedupe_key: e.chave, to_email: e.para, subject: e.assunto, html: corpo(e.titulo, e.texto, e.botao) }).select("id,to_email,subject,html,attempts").single();
  if (r.error?.code === "23505") return true; // já foi pedido antes
  return tentar(certo(r));
}

export async function reenviarEmails() {
  const l = certo(await semRestricao().from("email_outbox").select("id,to_email,subject,html,attempts").eq("status", "pendente").order("created_at").limit(50)) as Linha[];
  let ok = 0;
  for (const x of l) if (await tentar(x)) ok++;
  return `${ok} de ${l.length} e-mails reenviados`;
}
