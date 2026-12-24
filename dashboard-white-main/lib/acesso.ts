"use server";
import type { EmailOtpType, SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Aviso } from "@/lib/aviso";
import { caminhoSeguro } from "@/lib/caminho";
import { fazer } from "@/lib/resultado";
import { amb } from "@/lib/servidor/ambiente";
import { apagarArquivos } from "@/lib/servidor/arquivos";
import { admins, avisar } from "@/lib/servidor/avisos";
import { certo, email, eUuid, senha, texto, validar } from "@/lib/servidor/erros";
import { apagarFoto } from "@/lib/servidor/fotos";
import { ip, limitar } from "@/lib/servidor/limite";
import { cancelarNaHora } from "@/lib/servidor/pagamento";
import { pessoa, quem, sessao } from "@/lib/servidor/sessao";
import { avulso, comoPessoa, opcoesCookie, semRestricao } from "@/lib/servidor/supabase";

const CONFIRA = "Se este e-mail puder ser usado, você recebe um link em instantes.";

export const entrar = async (e: { email: string; senha: string; voltar?: string }) => {
  const r = await fazer(async () => {
    const v = validar(z.object({ email, senha: z.string().min(1, "Preencha a senha.").max(72) }), e);
    await limitar(`entrar-ip:${await ip()}`, 30, 300);
    await limitar(`entrar:${v.email}`, 8, 300);
    const { data, error } = await (await comoPessoa()).auth.signInWithPassword({ email: v.email, password: v.senha });
    if (error?.code === "email_not_confirmed") throw new Aviso("Confirme seu e-mail pelo link que enviamos.");
    if (error) throw new Aviso("E-mail ou senha não conferem.");
    const volta = caminhoSeguro(e.voltar, amb.site);
    return data.user.factors?.some((f) => f.status === "verified") ? `/verificar?voltar=${encodeURIComponent(volta)}` : volta;
  }, false);
  return r;
};

export const criarConta = async (e: { nome: string; email: string; senha: string; voltar?: string }) => fazer(async () => {
  const v = validar(z.object({ nome: texto("seu nome", 80), email, senha }), e);
  await limitar(`criar-ip:${await ip()}`, 10, 3600);
  await limitar(`criar:${v.email}`, 4, 3600);
  const { error } = await (await comoPessoa()).auth.signUp({ email: v.email, password: v.senha, options: { data: { full_name: v.nome }, emailRedirectTo: `${amb.site}${caminhoSeguro(e.voltar, amb.site)}` } });
  if (error?.code === "weak_password") throw new Aviso("Esta senha é fácil de adivinhar. Escolha outra.");
  if (error && error.code !== "user_already_exists") { console.error("Cadastro:", error.code); throw new Aviso("Não deu para criar a conta agora. Tente de novo."); }
  return CONFIRA; // a mesma resposta para e-mail novo ou já usado
}, false);

export const esqueci = async (e: { email: string }) => fazer(async () => {
  const para = validar(email, e.email);
  await limitar(`esqueci-ip:${await ip()}`, 10, 3600);
  await limitar(`esqueci:${para}`, 4, 3600);
  await (await comoPessoa()).auth.resetPasswordForEmail(para, { redirectTo: `${amb.site}/nova-senha` });
  return CONFIRA;
}, false);

const tiposLink = ["email", "recovery", "email_change"];
/** Os links dos e-mails. Só valem com um clique na tela: antivírus que abrem o link sozinhos não o gastam. */
export async function confirmarLink(f: FormData) {
  const token_hash = String(f.get("token_hash") ?? ""), tipo = String(f.get("type") ?? "");
  if (!token_hash || !tiposLink.includes(tipo)) redirect("/entrar?erro=link");
  const { data, error } = await (await comoPessoa()).auth.verifyOtp({ token_hash, type: tipo as EmailOtpType });
  if (error) redirect("/entrar?erro=link");
  if (tipo === "recovery" && data.user) {
    (await cookies()).set("recuperar", data.user.id, { ...opcoesCookie(), maxAge: 900 });
    redirect(data.user.factors?.some((f) => f.status === "verified") ? "/verificar?voltar=/nova-senha" : "/nova-senha");
  }
  redirect(caminhoSeguro(f.get("destino"), amb.site));
}

// novaSenha, criarEspaco e aceitarConvite: quem chama recarrega do zero, ver irDoZero. Um redirect daqui
// reaproveitaria o "/" que o navegador já conhece, e ele ainda aponta para /comecar.
/** Depois do link "esqueci a senha". A marca só existe se a pessoa chegou por ele. */
export const novaSenha = async (e: { senha: string }) => fazer(async () => {
  const nova = validar(senha, e.senha), c = await cookies(), p = await pessoa();
  if (!p || c.get("recuperar")?.value !== p.eu) throw new Aviso("O link venceu. Peça outro em Esqueci a senha.");
  const { error } = await p.sb.auth.updateUser({ password: nova });
  if (error) throw new Aviso(error.code === "same_password" ? "Esta já é a sua senha. Escolha outra." : "Não deu para trocar. Peça outro link.");
  await p.sb.auth.signOut({ scope: "others" });
  c.delete("recuperar");
}, false);

const fCodigo = z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, "O código tem 6 números."));
// SupabaseClient sem o tipo do banco: serve para o cliente da pessoa e para o avulso.
async function conferirCodigo(sb: Pick<SupabaseClient, "auth">, codigo: string) {
  const { data } = await sb.auth.mfa.listFactors(), f = data?.totp[0];
  if (!f || (await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: codigo })).error) throw new Aviso("O código não confere. Use o que está no aplicativo agora.");
}
/** Confere a senha e, se a pessoa ligou, a segunda etapa. Só depois troca a sessão por uma nova: errar não derruba ninguém. */
async function confirmarSenha(e: { senha: string; codigo?: string }) {
  const p = await pessoa(), atual = validar(z.string().max(72), e.senha);
  if (!p) redirect("/entrar");
  const codigo = p.duas ? validar(fCodigo, e.codigo ?? "") : "";
  await limitar(`senha:${p.eu}`, 6, 300);
  const c = avulso();
  if ((await c.auth.signInWithPassword({ email: p.email, password: atual })).error) throw new Aviso("A senha atual não confere.");
  try { if (p.duas) await conferirCodigo(c, codigo); } catch (erro) { await c.auth.signOut({ scope: "local" }); throw erro; }
  const { data: { session } } = await c.auth.getSession();
  if (!session || (await p.sb.auth.setSession(session)).error) throw new Error("A sessão nova não foi aceita");
  return p;
}
/** Entrada com a segunda etapa. */
export const verificarCodigo = async (e: { codigo: string; voltar?: string }) => fazer(async () => {
  const p = await quem();
  if (!p) redirect("/entrar");
  const codigo = validar(fCodigo, e.codigo);
  await limitar(`codigo:${p.eu}`, 6, 300);
  if (p.falta) await conferirCodigo(p.sb, codigo);
  return caminhoSeguro(e.voltar, amb.site);
}, false);
/** Começa a ligar a segunda etapa: devolve o desenho para o aplicativo ler. Só vale depois do primeiro código certo. */
export const iniciarDuasEtapas = async (e: { senha: string }) => fazer(async () => {
  const p = await confirmarSenha(e);
  if (p.duas) throw new Aviso("A verificação em duas etapas já está ligada.");
  const { data: antes } = await p.sb.auth.mfa.listFactors();
  for (const f of antes?.all ?? []) if (f.status === "unverified") await p.sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await p.sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Aplicativo ${Date.now()}`, issuer: "Dashboard White" });
  if (error) throw new Error(error.message);
  const svg = data.totp.qr_code.slice(data.totp.qr_code.indexOf(",") + 1);
  return { id: data.id, chave: data.totp.secret, qr: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}` };
}, false);
export const ligarDuasEtapas = async (e: { id: string; codigo: string }) => fazer(async () => {
  const p = await pessoa();
  if (!p) redirect("/entrar");
  const codigo = validar(fCodigo, e.codigo);
  await limitar(`codigo:${p.eu}`, 6, 300);
  if (!eUuid(e.id) || (await p.sb.auth.mfa.challengeAndVerify({ factorId: e.id, code: codigo })).error) throw new Aviso("O código não confere. Use o que está no aplicativo agora.");
});
export const desligarDuasEtapas = async (e: { senha: string; codigo?: string }) => fazer(async () => {
  const p = await confirmarSenha(e), { data } = await p.sb.auth.mfa.listFactors();
  for (const f of data?.all ?? []) { const { error } = await p.sb.auth.mfa.unenroll({ factorId: f.id }); if (error) throw new Error(error.message); }
  await p.sb.auth.refreshSession();
});
export const trocarSenha = async (e: { atual: string; nova: string; codigo?: string }) => fazer(async () => {
  const nova = validar(senha, e.nova), p = await confirmarSenha({ senha: e.atual, codigo: e.codigo });
  const { error } = await p.sb.auth.updateUser({ password: nova });
  if (error) throw new Aviso(error.code === "same_password" ? "Esta já é a sua senha. Escolha outra." : "Não deu para trocar a senha.");
  await p.sb.auth.signOut({ scope: "others" });
});
export const trocarEmail = async (e: { email: string; senha: string; codigo?: string }) => fazer(async () => {
  const novo = validar(email, e.email), p = await confirmarSenha(e);
  await limitar(`email:${p.eu}`, 4, 3600);
  await p.sb.auth.updateUser({ email: novo }, { emailRedirectTo: `${amb.site}/configuracoes` });
});

// Quem chama recarrega a página depois: ver irDoZero.
export const sair = async () => fazer(async () => { await (await comoPessoa({ sair: true })).auth.signOut({ scope: "local" }); }, false);
export const sairDeTudo = async () => fazer(async () => { await (await comoPessoa({ sair: true })).auth.signOut({ scope: "global" }); }, false);

export const criarEspaco = async (e: { nome: string }) => fazer(async () => {
  const p = await pessoa();
  if (!p) redirect("/entrar");
  certo(await p.sb.rpc("create_workspace", { p_name: validar(texto("o nome do espaço", 80), e.nome) }));
}, false);
export const trocarEspaco = async (id: string) => fazer(async () => {
  const s = await sessao();
  if (eUuid(id) && s.espacos.some((x) => x.id === id)) (await cookies()).set("espaco", id, { ...opcoesCookie(), maxAge: 31_536_000 });
}, false);
export const aceitarConvite = async (codigo: string) => fazer(async () => {
  const p = await pessoa();
  if (!p) redirect("/entrar");
  await limitar(`aceitar:${p.eu}`, 10, 300);
  const ws = certo(await p.sb.rpc("accept_invitation", { p_token: validar(z.string().max(100), codigo) })) as string;
  (await cookies()).set("espaco", ws, { ...opcoesCookie(), maxAge: 31_536_000 });
  await avisar(ws, (await admins(ws)).filter((a) => a !== p.eu), { titulo: "Convite aceito", texto: `${p.email} entrou no espaço`, href: "/equipe" });
}, false);

/** Apaga a pessoa e, se ela estiver sozinha, o espaço inteiro. */
export const excluirConta = async (e: { senha: string; codigo?: string }) => fazer(async () => {
    const p = await confirmarSenha(e), db = semRestricao();
    const foto = (await db.from("profiles").select("avatar_path").eq("id", p.eu).maybeSingle()).data?.avatar_path;
    const meus = certo(await db.from("memberships").select("workspace_id,role").eq("user_id", p.eu)) as { workspace_id: string; role: string }[];
    const apagar: string[] = [];
    for (const m of meus) {
      const todos = certo(await db.from("memberships").select("user_id,role").eq("workspace_id", m.workspace_id)) as { user_id: string; role: string }[];
      if (todos.length === 1) apagar.push(m.workspace_id);
      else if (m.role === "admin" && todos.filter((x) => x.role === "admin").length === 1) throw new Aviso("Só você administra um espaço com outras pessoas. Passe esse papel a alguém em Equipe antes de excluir a conta.");
    }
    for (const ws of apagar) {
      await cancelarNaHora(ws);
      const f = certo(await db.from("files").select("id").eq("workspace_id", ws)) as { id: string }[];
      for (let i = 0; i < f.length; i += 100) await apagarArquivos(ws, f.slice(i, i + 100).map((x) => x.id));
      certo({ data: 1, error: (await db.from("workspaces").delete().eq("id", ws)).error });
    }
    const { error } = await db.auth.admin.deleteUser(p.eu);
    if (error) throw new Error(error.message);
    if (foto) await apagarFoto(foto);
    await (await comoPessoa({ sair: true })).auth.signOut({ scope: "local" });
}, false);
