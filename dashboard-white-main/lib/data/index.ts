import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { Aviso } from "@/lib/aviso";
import { planos } from "@/lib/planos";
import { amb, producao } from "@/lib/servidor/ambiente";
import { apagarArquivos, BALDE, lerAnexos, textoDoArquivo, tipoDoNome } from "@/lib/servidor/arquivos";
import { avisar } from "@/lib/servidor/avisos";
import { cobrar } from "@/lib/servidor/creditos";
import { enviarEmail } from "@/lib/servidor/email";
import { certo, email as formaEmail, eUuid, limpo, livre, mudou, SUMIU, texto, uuid, validar } from "@/lib/servidor/erros";
import { apagarFoto, enderecoFoto, guardarFoto } from "@/lib/servidor/fotos";
import { exigirIA, iaLigada, type Fala } from "@/lib/servidor/ia";
import { limitar } from "@/lib/servidor/limite";
import { quemAdministra, quemEscreve, sessao } from "@/lib/servidor/sessao";
import { lerSite } from "@/lib/servidor/site";
import { semRestricao } from "@/lib/servidor/supabase";
import { cortar } from "@/lib/formato";
import type { Semana } from "@/lib/semana";
import { modelos as prontos } from "./modelos";
import { CUSTO_TEXTO, custoIA, LIMITE_ARQUIVO, nomesIA, type Anexo, type Arquivo, type Aviso as Notificacao, type Conta, type Fatura, type Fonte, type Idioma, type Imagem, type Mensagem, type ModeloIA, type OpcaoProjeto, type Papel, type Pessoa, type Projeto, type Prompt, type Proporcao, type ResumoConversa, type StatusProjeto, type TipoArquivo } from "./tipos";

// Única porta para os dados. As leituras usam o cliente da pessoa logada: quem decide o que ela vê é o banco (RLS).
// O que o banco só deixa o servidor gravar usa semRestricao(), sempre depois de conferir sessão, papel e espaço.
export { Aviso };

type S = Awaited<ReturnType<typeof sessao>>;
const ms = (v: string) => Date.parse(v);
const soma = (v: number[]) => v.reduce((a, b) => a + b, 0);
const ou = (v: string | null | undefined) => v ?? undefined;

/* ───── Leitura ───── */

const favoritos = async (s: S) => new Set((certo(await s.sb.from("favorites").select("item_id").eq("workspace_id", s.ws)) as { item_id: string }[]).map((f) => f.item_id));
type LP = { id: string; name: string; description: string; status: StatusProjeto; progress: number; archived_at: string | null; updated_at: string };
const cProjeto = "id,name,description,status,progress,archived_at,updated_at";
const dProjeto = (f: Set<string>) => (p: LP): Projeto => ({ id: p.id, nome: p.name, sobre: p.description, status: p.status, progresso: p.progress, favorito: f.has(p.id), arquivado: !!p.archived_at, em: ms(p.updated_at) });
type LC = { id: string; title: string; project_id: string | null; model: ModeloIA; pinned: boolean; created_by: string; last_message_at: string; p: { name: string } | null };
const cConversa = "id,title,project_id,model,pinned,created_by,last_message_at,p:projects(name)";
const dConversa = (s: S) => (c: LC): ResumoConversa => ({ id: c.id, titulo: c.title, projetoId: ou(c.project_id), projeto: c.p?.name, modelo: c.model, fixada: c.pinned, minha: c.created_by === s.eu, em: ms(c.last_message_at) });
type LA = { id: string; name: string; kind: TipoArquivo; size_bytes: number; project_id: string | null; updated_at: string };
const cArquivo = "id,name,kind,size_bytes,project_id,updated_at";
const dArquivo = (a: LA): Arquivo => ({ id: a.id, nome: a.name, tipo: a.kind, tamanho: a.size_bytes, projetoId: ou(a.project_id), em: ms(a.updated_at) });
type LI = { id: string; prompt: string; aspect: Proporcao; project_id: string | null; seed: number; created_at: string };
const cImagem = "id,prompt,aspect,project_id,seed,created_at";
const dImagem = (f: Set<string>) => (i: LI): Imagem => ({ id: i.id, descricao: i.prompt, proporcao: i.aspect, projetoId: ou(i.project_id), favorita: f.has(i.id), semente: i.seed, em: ms(i.created_at) });
type LF = { id: string; name: string; kind: Fonte["tipo"]; location: string | null; project_id: string | null; status: Fonte["status"]; synced_at: string };
const cFonte = "id,name,kind,location,project_id,status,synced_at";
const dFonte = (f: LF): Fonte => ({ id: f.id, nome: f.name, tipo: f.kind, local: f.location ?? "", projetoId: ou(f.project_id), status: f.status, em: ms(f.synced_at) });
type LR = { id: string; title: string; category: string; body: string; use_count: number; a: { full_name: string } | null };

const lerProjetos = async (s: S) => (certo(await s.sb.from("projects").select(cProjeto).eq("workspace_id", s.ws).order("updated_at", { ascending: false })) as LP[]).map(dProjeto(await favoritos(s)));
const lerConversas = async (s: S) => (certo(await s.sb.from("conversations").select(cConversa).eq("workspace_id", s.ws).order("last_message_at", { ascending: false })) as unknown as LC[]).map(dConversa(s));
const lerArquivos = async (s: S) => (certo(await s.sb.from("files").select(cArquivo).eq("workspace_id", s.ws).eq("status", "pronto").order("updated_at", { ascending: false })) as LA[]).map(dArquivo);
const lerImagens = async (s: S) => (certo(await s.sb.from("images").select(cImagem).eq("workspace_id", s.ws).order("created_at", { ascending: false })) as LI[]).map(dImagem(await favoritos(s)));
const lerPrompts = async (s: S): Promise<Prompt[]> => { const f = await favoritos(s); return (certo(await s.sb.from("prompts").select("id,title,category,body,use_count,a:profiles(full_name)").eq("workspace_id", s.ws).order("use_count", { ascending: false })) as unknown as LR[]).map((p) => ({ id: p.id, titulo: p.title, categoria: p.category, texto: p.body, usos: p.use_count, favorito: f.has(p.id), autor: p.a?.full_name || "Alguém que saiu" })); };

async function lerUso(s: S) {
  const u = certo(await s.sb.rpc("usage_stats", { p_ws: s.ws })) as { por_uso: { chave: string; valor: number }[]; semanas: number[]; grade: { dia: number; faixa: number; n: number }[]; antes: { dia: number; n: number }[]; pessoas: { user_id: string | null; valor: number }[]; projetos: { project_id: string | null; nome: string | null; valor: number }[]; tokens: number };
  const semana: Semana = Array.from({ length: 7 }, () => Array<number>(12).fill(0)), antes = Array<number>(7).fill(0);
  u.grade.forEach((g) => { semana[g.dia][g.faixa] = g.n; });
  u.antes.forEach((a) => { antes[a.dia] = a.n; });
  const nome = (c: string) => nomesIA[c as ModeloIA] ?? (c === "imagens" ? "Imagens" : "Documentos");
  return { semana, dias: semana.map(soma), diasAntes: antes, semanas: u.semanas, porUso: u.por_uso.map((x) => ({ label: nome(x.chave), value: x.valor })), pessoas: u.pessoas, projetos: u.projetos, tokens: u.tokens };
}
function lerCreditos(s: S) {
  const e = s.espaco, saldo = e.plan_credits + e.extra_credits, mensal = planos[e.plan].creditos;
  return { saldo, usados: Math.max(0, mensal - e.plan_credits), total: Math.max(saldo, mensal + e.extra_credits), renova: e.credits_reset_at ? ms(e.credits_reset_at) : Date.now() };
}
async function lerEquipe(s: S): Promise<Pessoa[]> {
  const [t, c, u] = await Promise.all([s.sb.rpc("team", { p_ws: s.ws }), s.sb.from("invitations").select("id,email,role").eq("workspace_id", s.ws).is("accepted_at", null).gt("expires_at", new Date().toISOString()), lerUso(s)]);
  const gente = certo(t) as { id: string; user_id: string; name: string; email: string; role: Papel }[];
  const fotos = new Map((certo(await s.sb.from("profiles").select("id,avatar_path").in("id", gente.map((m) => m.user_id))) as { id: string; avatar_path: string | null }[]).map((f) => [f.id, enderecoFoto(f.avatar_path)]));
  return [
    ...gente.map((m): Pessoa => ({ id: m.id, nome: m.name || m.email.split("@")[0], email: m.email, papel: m.role, status: "ativa", creditos: u.pessoas.find((x) => x.user_id === m.user_id)?.valor ?? 0, eu: m.user_id === s.eu, foto: fotos.get(m.user_id) })),
    ...(certo(c) as { id: string; email: string; role: Papel }[]).map((i): Pessoa => ({ id: i.id, nome: i.email.split("@")[0], email: i.email, papel: i.role, status: "convidada", creditos: 0 })),
  ];
}

export async function painel() {
  const s = await sessao();
  const [todos, co, im, ar, pm, u, eq, ct] = await Promise.all([lerProjetos(s), lerConversas(s), lerImagens(s), lerArquivos(s), lerPrompts(s), lerUso(s), lerEquipe(s), conta()]);
  const pr = todos.filter((p) => !p.arquivado);
  const porTipo = new Map<TipoArquivo, number>();
  ar.forEach((a) => porTipo.set(a.tipo, (porTipo.get(a.tipo) ?? 0) + a.tamanho));
  const porProjeto = [...pr.map((p) => ({ label: p.nome, value: co.filter((c) => c.projetoId === p.id).length })), { label: "Sem projeto", value: co.filter((c) => !c.projetoId).length }];
  const n = (st: StatusProjeto) => pr.filter((p) => p.status === st).length;
  return {
    nome: ct.nome, novo: !co.length && !todos.length && !im.length, semana: u.semana, dias: u.dias, diasAntes: u.diasAntes, atividades: soma(u.dias), atividadesAntes: soma(u.diasAntes),
    creditos: { ...lerCreditos(s), semanas: u.semanas, porUso: u.porUso },
    projetos: { ativo: n("ativo"), pausado: n("pausado"), concluido: n("concluido") },
    conversas: co.length, conversasNovas: co.filter((c) => Date.now() - c.em < 7 * 86_400_000).length, imagens: im.length, favoritas: im.filter((i) => i.favorita).length,
    porProjeto: porProjeto.filter((p) => p.value).sort((x, y) => y.value - x.value).slice(0, 5),
    armazenamento: { usado: soma(ar.map((a) => a.tamanho)), limite: s.espaco.storage_limit_bytes, porTipo: [...porTipo].map(([tipo, value]) => ({ tipo, value })).sort((x, y) => y.value - x.value) },
    prompts: pm.slice(0, 4), recentes: co.slice(0, 5), arquivos: ar.slice(0, 4), equipe: eq, lugares: s.espaco.seat_limit,
  };
}
export async function conta(): Promise<Conta> {
  const s = await sessao();
  const p = certo(await s.sb.from("profiles").select("full_name,notify,language,avatar_path").eq("id", s.eu).single()) as { full_name: string; notify: Conta["avisos"]; language: Idioma; avatar_path: string | null };
  return { nome: p.full_name || s.email.split("@")[0], email: s.email, plano: planos[s.espaco.plan].nome, papel: s.papel, espaco: s.espaco.name, espacoId: s.ws, espacos: s.espacos, foto: enderecoFoto(p.avatar_path), idioma: p.language, duasEtapas: s.duas, avisos: p.notify };
}
export async function saldo() { return lerCreditos(await sessao()).saldo; }
export async function avisos(): Promise<Notificacao[]> {
  const s = await sessao();
  return (certo(await s.sb.from("notifications").select("id,title,body,href,read_at,created_at").eq("workspace_id", s.ws).order("created_at", { ascending: false }).limit(30)) as { id: string; title: string; body: string; href: string; read_at: string | null; created_at: string }[]).map((n) => ({ id: n.id, titulo: n.title, texto: n.body, href: n.href, lido: !!n.read_at, em: ms(n.created_at) }));
}
export async function indice() {
  const s = await sessao(), [p, c, a] = await Promise.all([lerProjetos(s), lerConversas(s), lerArquivos(s)]);
  return { projetos: p.map(({ id, nome }) => ({ id, nome })), conversas: c.map(({ id, titulo }) => ({ id, titulo })), documentos: a.filter((x) => x.tipo === "documento").map(({ id, nome }) => ({ id, titulo: nome })) };
}
export async function projetos() { const s = await sessao(), [p, c] = await Promise.all([lerProjetos(s), lerConversas(s)]); return p.map((x) => ({ ...x, conversas: c.filter((y) => y.projetoId === x.id).length })); }
/** Todos, para dar nome ao que já está neles. Para escolher um, a tela tira os arquivados. */
export async function opcoesProjeto(): Promise<OpcaoProjeto[]> { const s = await sessao(); return (certo(await s.sb.from("projects").select("id,name,archived_at").eq("workspace_id", s.ws).order("name")) as { id: string; name: string; archived_at: string | null }[]).map((p) => ({ id: p.id, nome: p.name, arquivado: !!p.archived_at })); }
export async function projeto(alvo: string) {
  if (!eUuid(alvo)) return null;
  const s = await sessao();
  const [p, c, a, f, i, pessoas] = await Promise.all([lerProjetos(s), lerConversas(s), lerArquivos(s), lerFontes(s), lerImagens(s), lerEquipe(s)]);
  const eu = p.find((x) => x.id === alvo), meu = (x: { projetoId?: string }) => x.projetoId === alvo;
  return eu ? { ...eu, conversas: c.filter(meu), arquivos: a.filter(meu), fontes: f.filter(meu), imagens: i.filter(meu), pessoas, lugares: s.espaco.seat_limit, admin: s.papel === "admin" } : null;
}
export async function conversas() { return lerConversas(await sessao()); }
export async function conversa(alvo: string) {
  if (!eUuid(alvo)) return null;
  const s = await sessao();
  const c = certo(await s.sb.from("conversations").select(cConversa).eq("workspace_id", s.ws).eq("id", alvo).maybeSingle()) as unknown as LC | null;
  if (!c) return null;
  const m = (certo(await s.sb.from("messages").select("id,author,body,attachments,status,created_at").eq("conversation_id", alvo).neq("status", "streaming").order("created_at", { ascending: false }).limit(1000)) as { id: string; author: Mensagem["autor"]; body: string; attachments: Anexo[]; status: string; created_at: string }[]).reverse(); // as mais novas
  // Conversa recém-criada, no relógio do servidor: a tela pede a primeira resposta.
  return { ...dConversa(s)(c), recente: m.length === 1 && Date.now() - ms(m[0].created_at) < 15_000, mensagens: m.map((x): Mensagem => ({ id: x.id, autor: x.author, texto: x.body, anexos: x.attachments, em: ms(x.created_at), interrompida: x.status === "stopped" || undefined })) };
}
export async function imagens() { return lerImagens(await sessao()); }
export async function arquivos() { return lerArquivos(await sessao()); }
export async function espacoArquivos() { return (await sessao()).espaco.storage_limit_bytes; }
export async function documento(alvo: string) {
  if (!eUuid(alvo)) return null;
  const s = await sessao();
  const d = certo(await s.sb.from("documents").select("body,revision,updated_at,share_token,f:files(name)").eq("workspace_id", s.ws).eq("id", alvo).maybeSingle()) as unknown as { body: string; revision: number; updated_at: string; share_token: string | null; f: { name: string } } | null;
  if (!d) return null;
  const v = certo(await s.sb.from("document_versions").select("number,title,body,created_at,a:profiles(full_name)").eq("document_id", alvo).order("number", { ascending: false }).limit(50)) as unknown as { number: number; title: string; body: string; created_at: string; a: { full_name: string } | null }[];
  const l = certo(await s.sb.from("document_sources").select("source_id").eq("workspace_id", s.ws).eq("document_id", alvo)) as { source_id: string }[];
  return { id: alvo, codigo: d.share_token, fontes: l.map((x) => x.source_id), titulo: d.f.name, texto: d.body, revisao: d.revision, em: ms(d.updated_at), versoes: v.map((x) => ({ numero: x.number, autor: x.a?.full_name || "alguém que saiu", titulo: x.title, texto: x.body, em: ms(x.created_at) })) };
}
const lerFontes = async (s: S) => (certo(await s.sb.from("sources").select(cFonte).eq("workspace_id", s.ws).order("synced_at", { ascending: false })) as LF[]).map(dFonte);
export async function fontes() { return lerFontes(await sessao()); }
export async function prompts() { return lerPrompts(await sessao()); }
export async function modelos() { return prontos; }
export async function podeEditar() { return (await sessao()).papel !== "leitor"; }
export async function equipe() { const s = await sessao(); return { lista: await lerEquipe(s), lugares: s.espaco.seat_limit, admin: s.papel === "admin" }; }
export async function cobranca() {
  const s = await sessao(), e = s.espaco;
  const [f, t] = await Promise.all([s.sb.from("invoices").select("id,issued_at,amount_cents,status,pdf_url").eq("workspace_id", s.ws).neq("status", "draft").order("issued_at", { ascending: false }).limit(24), lerEquipe(s)]);
  const faturas = (certo(f) as { id: string; issued_at: string; amount_cents: number; status: string; pdf_url: string | null }[]).map((x): Fatura => ({ id: x.id, em: ms(x.issued_at), centavos: x.amount_cents, status: x.status === "paid" ? "paga" : x.status === "open" ? "aberta" : "cancelada", link: ou(x.pdf_url) }));
  return { ...lerCreditos(s), plano: e.plan, atrasado: e.plan_status === "past_due", termina: e.plan_ends_at ? ms(e.plan_ends_at) : null, assinante: !!e.stripe_subscription_id, cliente: !!e.stripe_customer_id, admin: s.papel === "admin", ligado: !!amb.stripe, faturas, pessoas: t.length, lugares: e.seat_limit, espaco: e.storage_limit_bytes };
}
export async function uso() {
  const s = await sessao(), [u, t] = await Promise.all([lerUso(s), s.sb.rpc("team", { p_ws: s.ws })]);
  const nomes = new Map((certo(t) as { user_id: string; name: string; email: string }[]).map((m) => [m.user_id, m.name || m.email.split("@")[0]]));
  return { ...u, usados: soma(u.porUso.map((x) => x.value)), pessoas: u.pessoas.map((p) => ({ label: nomes.get(p.user_id ?? "") ?? "Quem já saiu", value: p.valor })).sort((a, b) => b.value - a.value), projetos: u.projetos.map((p) => ({ label: p.nome ?? "Sem projeto", value: p.valor })) };
}
/** O que qualquer pessoa com o link vê: só o título e o texto. */
export async function documentoPublico(codigo: string) {
  if (!/^[\w-]{32}$/.test(codigo)) return null;
  const d = certo(await semRestricao().from("documents").select("body,f:files(name)").eq("share_token", codigo).maybeSingle()) as unknown as { body: string; f: { name: string } } | null;
  return d ? { titulo: d.f.name, texto: d.body } : null;
}
/** Caminho da foto de alguém do mesmo espaço. Quem decide se a pessoa pode ver é o banco. */
export async function fotoDe(alvo: string) {
  if (!eUuid(alvo)) return null;
  const s = await sessao();
  return (certo(await s.sb.from("profiles").select("avatar_path").eq("id", alvo).maybeSingle()) as { avatar_path: string | null } | null)?.avatar_path ?? null;
}

/* ───── Escrita ───── */

const idOuNada = z.union([uuid, z.literal("")]).optional().transform((v) => v || null);
async function meuProjeto(s: S, id: string | null) {
  if (id && !certo(await s.sb.from("projects").select("id").eq("workspace_id", s.ws).eq("id", id).maybeSingle())) throw new Aviso(SUMIU);
  return id;
}
async function favoritar(tipo: "project" | "image" | "prompt", alvo: string, quer?: boolean) {
  const s = await sessao(), id = validar(uuid, alvo);
  const tem = certo(await s.sb.from("favorites").select("id").eq("item_id", id)) as { id: string }[];
  if (quer === tem.length > 0) return;
  if (tem.length) certo({ data: 1, error: (await s.sb.from("favorites").delete().eq("item_id", id)).error });
  else certo({ data: 1, error: (await s.sb.from("favorites").insert({ workspace_id: s.ws, item_type: tipo, item_id: id })).error });
}

const fProjeto = z.object({ nome: texto("o nome do projeto", 80), sobre: livre("a descrição", 2000) });
export async function criarProjeto(e: { nome: string; sobre: string; modelo?: string }) {
  const s = await quemEscreve(), v = validar(fProjeto, e);
  const p = certo(await s.sb.from("projects").insert({ workspace_id: s.ws, name: v.nome, description: v.sobre || prontos.find((m) => m.id === e.modelo)?.texto || "" }).select("id").single());
  return p.id as string;
}
export async function editarProjeto(alvo: string, e: Partial<Pick<Projeto, "nome" | "sobre" | "status" | "progresso" | "favorito" | "arquivado">>) {
  const v = validar(fProjeto.extend({ status: z.enum(["ativo", "pausado", "concluido"]), progresso: z.coerce.number().min(0).max(100).transform(Math.round), favorito: z.boolean(), arquivado: z.boolean() }).partial(), e);
  if (v.favorito !== undefined) await favoritar("project", alvo, v.favorito);
  const campos = { name: v.nome, description: v.sobre, status: v.status, progress: v.progresso, archived_at: v.arquivado === undefined ? undefined : v.arquivado ? new Date().toISOString() : null };
  if (Object.values(campos).every((x) => x === undefined)) return;
  const s = await quemEscreve();
  mudou(await s.sb.from("projects").update(campos).eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id"));
}
export async function excluirProjeto(alvo: string) { const s = await quemEscreve(); mudou(await s.sb.from("projects").delete().eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id")); }

const fModelo = z.enum(["rapido", "equilibrado", "detalhado"]).catch("equilibrado");
const fAnexos = z.array(z.object({ tipo: z.enum(["arquivo", "imagem", "link"]), nome: texto("o anexo", 300), id: uuid.optional() })).max(5, "Use até 5 anexos por mensagem.").default([]);
const fMensagem = texto("a mensagem", 8000);

export async function criarConversa(e: { texto: string; modelo: string; projetoId?: string; anexos?: Anexo[] }) {
  const s = await quemEscreve(), v = validar(z.object({ texto: fMensagem, modelo: fModelo, projetoId: idOuNada, anexos: fAnexos }), e);
  const titulo = cortar(v.texto.split("\n")[0], 48);
  const c = certo(await s.sb.from("conversations").insert({ workspace_id: s.ws, title: titulo, model: v.modelo, project_id: await meuProjeto(s, v.projetoId) }).select("id").single());
  certo({ data: 1, error: (await semRestricao().from("messages").insert({ workspace_id: s.ws, conversation_id: c.id, created_by: s.eu, author: "pessoa", body: v.texto, attachments: v.anexos })).error });
  return c.id as string;
}
export async function editarConversa(alvo: string, e: { titulo?: string; fixada?: boolean; projetoId?: string }) {
  const s = await quemEscreve(), v = validar(z.object({ titulo: texto("o nome", 80).optional(), fixada: z.boolean().optional(), projetoId: idOuNada }), e);
  mudou(await s.sb.from("conversations").update({ title: v.titulo, pinned: v.fixada, ...(e.projetoId === undefined ? {} : { project_id: await meuProjeto(s, v.projetoId) }) }).eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id"));
}
export async function excluirConversa(alvo: string) { const s = await sessao(); mudou(await s.sb.from("conversations").delete().eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id")); }

/** Cobra e prepara a resposta. Quem chama termina com guardar() ou desistir(). */
export async function prepararResposta(alvo: string, e: { mensagemId?: string; texto?: string; anexos?: Anexo[]; modelo?: string; respostaId: string }) {
  exigirIA();
  const s = await quemEscreve(), db = semRestricao();
  const v = validar(z.object({ mensagemId: uuid.optional(), texto: fMensagem.optional(), anexos: fAnexos, respostaId: uuid }), e);
  await limitar(`chat:${s.eu}`, 20, 60);
  const c = certo(await s.sb.from("conversations").select("id,project_id,model,created_by").eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).maybeSingle()) as { id: string; project_id: string | null; model: ModeloIA; created_by: string } | null;
  if (!c) throw new Aviso("Esta conversa não existe mais.");
  if (c.created_by !== s.eu) throw new Aviso("Só quem começou a conversa pode continuar nela.");
  const abertas = certo(await db.from("messages").select("id").eq("conversation_id", c.id).eq("status", "streaming").gt("created_at", new Date(Date.now() - 120_000).toISOString()));
  if (abertas.length) throw new Aviso("A resposta anterior ainda está sendo escrita. Espere um pouco.");
  if (certo(await db.from("messages").select("id").eq("id", v.respostaId)).length) throw new Aviso("Esta resposta já foi criada.");
  const modelo = e.modelo === undefined ? c.model : validar(fModelo, e.modelo);

  const { chave, devolver } = await cobrar(s, { tipo: "chat", valor: custoIA[modelo], modelo, projetoId: c.project_id });
  const base = { workspace_id: s.ws, conversation_id: c.id };
  try {
    if (v.mensagemId && v.texto) certo({ data: 1, error: (await db.from("messages").upsert({ ...base, id: v.mensagemId, created_by: s.eu, author: "pessoa", body: v.texto, attachments: v.anexos }, { onConflict: "id", ignoreDuplicates: true })).error });
    // Ao refazer, a resposta antiga fica fora do contexto e só sai quando a nova estiver guardada.
    const u = certo((await db.from("messages").select("created_at").eq("conversation_id", c.id).eq("author", "pessoa").order("created_at", { ascending: false }).limit(1).maybeSingle())) as { created_at: string } | null;
    const ant = (certo(await db.from("messages").select("author,body,attachments").eq("conversation_id", c.id).neq("status", "streaming").lte("created_at", u?.created_at ?? new Date().toISOString()).order("created_at", { ascending: false }).limit(30)) as { author: "pessoa" | "ia"; body: string; attachments: Anexo[] }[]).reverse();
    while (ant[0]?.author === "ia") ant.shift();
    if (!ant.length) throw new Aviso("Escreva uma mensagem primeiro.");
    // O lugar da resposta fica reservado: o mesmo id não responde duas vezes.
    const r = await db.from("messages").insert({ ...base, id: v.respostaId, author: "ia", body: "", status: "streaming", charge_key: chave }).select("created_at").single();
    if (r.error) throw r.error.code === "23505" ? new Aviso("Esta resposta já foi criada.") : new Error(r.error.message);
    const desistir = async () => { await db.from("messages").delete().eq("id", v.respostaId).eq("conversation_id", c.id).eq("status", "streaming"); await devolver(); };
    try {
      const agora = new Date().toISOString();
      await db.from("conversations").update({ model: modelo, last_message_at: agora }).eq("id", c.id);
      let contexto = "", falas: Fala[] = [];
      if (iaLigada()) {
        const [p, f] = await Promise.all([c.project_id ? db.from("projects").select("name,description").eq("id", c.project_id).maybeSingle() : null, db.from("sources").select("name,content,project_id").eq("workspace_id", s.ws).eq("status", "pronta").or(c.project_id ? `project_id.is.null,project_id.eq.${c.project_id}` : "project_id.is.null").order("synced_at", { ascending: false }).limit(10)]);
        if (p?.data) contexto += `<contexto projeto="${p.data.name}">\n${p.data.description}\n</contexto>\n`;
        for (const x of (f.data ?? []) as { name: string; content: string }[]) if (x.content) contexto += `<fonte nome="${x.name}">\n${x.content.slice(0, 8000)}\n</fonte>\n`;
        // Anexos: os da pergunta atual e os da última pergunta que teve algum.
        const comAnexo = ant.map((m, i) => (m.attachments.length ? i : -1)).filter((i) => i >= 0).slice(-2);
        falas = await Promise.all(ant.map(async (m, i): Promise<Fala> => ({ autor: m.author, partes: [...(comAnexo.includes(i) ? await lerAnexos(s.ws, m.attachments) : []), { type: "text", text: m.body || "(sem texto)" }] })));
      }
      return {
        pergunta: ant.at(-1)!.body, modelo, contexto, falas, desistir, idioma: (await conta()).idioma,
        tokens: async (n: number) => { await db.from("credit_entries").update({ tokens: n }).eq("workspace_id", s.ws).eq("idempotency_key", chave); },
        guardar: async (t: string, interrompida: boolean) => {
          const { error } = await db.from("messages").update({ body: limpo(t), status: interrompida ? "stopped" : "done" }).eq("id", v.respostaId).eq("conversation_id", c.id);
          if (error) { console.error("Resposta não guardada:", error.message); await desistir(); return; }
          // Uma pergunta, uma resposta.
          if (u) await db.from("messages").delete().eq("conversation_id", c.id).eq("author", "ia").neq("status", "streaming").neq("id", v.respostaId).gt("created_at", u.created_at).lt("created_at", r.data.created_at);
        },
      };
    } catch (erro) { await db.from("messages").delete().eq("id", v.respostaId).eq("conversation_id", c.id); throw erro; }
  } catch (erro) { await devolver(); throw erro; }
}

/** Enquanto não há provedor de imagens, cria desenhos de amostra e não cobra. */
export async function gerarImagens(e: { descricao: string; proporcao: Proporcao; quantidade: number; projetoId?: string }) {
  const s = await quemEscreve(), v = validar(z.object({ descricao: texto("a descrição da imagem", 500), proporcao: z.enum(["1:1", "4:3", "16:9", "9:16"]).catch("1:1"), quantidade: z.coerce.number().int().min(1).max(4).catch(1), projetoId: idOuNada }), e);
  await limitar(`imagens:${s.eu}`, 20, 60);
  const project_id = await meuProjeto(s, v.projetoId);
  certo({ data: 1, error: (await semRestricao().from("images").insert(Array.from({ length: v.quantidade }, () => ({ workspace_id: s.ws, created_by: s.eu, project_id, prompt: v.descricao, aspect: v.proporcao, seed: Math.floor(Math.random() * 1e9) })))).error });
}
export const favoritarImagem = async (alvo: string) => favoritar("image", alvo);
export async function excluirImagem(alvo: string) { const s = await quemEscreve(); mudou(await semRestricao().from("images").delete().eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id")); }

/** Passo 1 do envio: reserva o espaço e devolve um link que vence, um por arquivo. */
export async function prepararEnvio(lista: { nome: string; tamanho: number }[], projetoId?: string) {
  const s = await quemEscreve(), db = semRestricao();
  const v = validar(z.array(z.object({ nome: texto("o nome do arquivo", 200), tamanho: z.number().int().min(1, "Este arquivo está vazio.").max(LIMITE_ARQUIVO, "Cada arquivo pode ter até 25 MB.") })).min(1).max(20, "Envie até 20 arquivos por vez."), lista);
  const tipos = v.map((a) => tipoDoNome(a.nome));
  await limitar(`envio:${s.eu}`, 30, 60);
  const p = await meuProjeto(s, validar(idOuNada, projetoId));
  const saida: { id: string; url: string; mime: string; tipo: TipoArquivo }[] = [];
  for (const [i, a] of v.entries()) {
    const id = certo(await db.rpc("reserve_file", { p_ws: s.ws, p_user: s.eu, p_project: p as string /* pode ser nulo */, p_name: a.nome, p_kind: tipos[i].tipo, p_mime: tipos[i].mime, p_size: a.tamanho })) as string;
    const l = await db.storage.from(BALDE).createSignedUploadUrl(`${s.ws}/${id}`);
    if (l.error) { await db.from("files").delete().eq("id", id); throw new Error(l.error.message); }
    saida.push({ id, url: l.data.signedUrl, ...tipos[i] });
  }
  return saida;
}
/** Passo 2: confere o que chegou de verdade. O que não bate é apagado. */
export async function concluirEnvio(ids: string[]) {
  const s = await quemEscreve(), db = semRestricao();
  const l = certo(await db.from("files").select("id,mime,size_bytes,storage_path").eq("workspace_id", s.ws).eq("created_by", s.eu).eq("status", "enviando").in("id", validar(z.array(uuid).min(1).max(20), ids))) as { id: string; mime: string; size_bytes: number; storage_path: string }[];
  const bons: string[] = [], ruins: string[] = [];
  for (const f of l) {
    const { data } = await db.storage.from(BALDE).info(f.storage_path);
    (data && Number(data.size) === f.size_bytes && data.contentType === f.mime ? bons : ruins).push(f.id);
  }
  if (bons.length) certo({ data: 1, error: (await db.from("files").update({ status: "pronto" }).in("id", bons)).error });
  if (ruins.length) await apagarArquivos(s.ws, ruins);
  if (bons.length < ids.length) throw new Aviso(bons.length ? "Alguns arquivos não chegaram inteiros. Envie de novo." : "O arquivo não chegou inteiro. Envie de novo.");
}
/** Link para baixar, válido por um minuto. Nulo se a pessoa não pode ver. */
export async function linkDoArquivo(alvo: string) {
  if (!eUuid(alvo)) return null;
  const s = await sessao();
  const f = certo(await s.sb.from("files").select("name,storage_path").eq("workspace_id", s.ws).eq("id", alvo).eq("status", "pronto").maybeSingle()) as { name: string; storage_path: string | null } | null;
  if (!f?.storage_path) return null;
  const { data } = await semRestricao().storage.from(BALDE).createSignedUrl(f.storage_path, 60, { download: f.name });
  return data?.signedUrl ?? null;
}
export async function excluirArquivos(ids: string[]) { const s = await quemEscreve(); await apagarArquivos(s.ws, validar(z.array(uuid).min(1).max(200), ids)); }

export async function criarDocumento(modelo?: string) {
  const s = await quemEscreve(), m = prontos.find((x) => x.id === modelo && x.tipo === "documento");
  return certo(await s.sb.rpc("create_document", { p_ws: s.ws, p_title: m?.titulo ?? "Documento sem título", p_body: m?.texto ?? "" })) as string;
}
export async function salvarDocumento(alvo: string, e: { titulo: string; texto: string; revisao: number }) {
  const s = await quemEscreve(), v = validar(z.object({ titulo: texto("o título", 120), texto: z.string().overwrite(limpo).max(100_000, "Use até 100.000 caracteres no texto."), revisao: z.number().int() }), e);
  const id = validar(uuid, alvo);
  const n = certo(await s.sb.rpc("save_document", { p_id: id, p_title: v.titulo, p_body: v.texto, p_revision: v.revisao })) as number;
  const d = (await semRestricao().from("documents").select("created_by,p:profiles(notify)").eq("id", id).maybeSingle()).data as unknown as { created_by: string | null; p: { notify: Conta["avisos"] } | null } | null;
  if (d?.created_by && d.created_by !== s.eu && d.p?.notify.equipe) await avisar(s.ws, [d.created_by], { titulo: `${(await conta()).nome} editou um documento`, texto: v.titulo, href: `/documentos/${id}`, chave: `doc:${id}:${new Date().toISOString().slice(0, 10)}` });
  return n;
}
/** Liga ou desliga o link público. Ligar de novo cria outro endereço: o antigo não volta a valer. */
export async function compartilharDocumento(alvo: string, liga: boolean) {
  const s = await quemEscreve(), codigo = liga ? randomBytes(24).toString("base64url") : null, q = semRestricao().from("documents").update({ share_token: codigo }).eq("workspace_id", s.ws).eq("id", validar(uuid, alvo));
  const r = certo(await (liga ? q.is("share_token", null) : q).select("id")) as { id: string }[];
  if (r.length) return codigo;
  // Já estava ligado, por outra aba ou pessoa: vale o endereço que existe.
  const d = liga ? (certo(await semRestricao().from("documents").select("share_token").eq("workspace_id", s.ws).eq("id", alvo).maybeSingle()) as { share_token: string | null } | null) : null;
  if (!d?.share_token) throw new Aviso(SUMIU);
  return d.share_token;
}
export async function ligarFonte(alvo: string, fonte: string, liga: boolean) {
  const s = await quemEscreve(), v = { workspace_id: s.ws, document_id: validar(uuid, alvo), source_id: validar(uuid, fonte) };
  const { error } = liga ? await s.sb.from("document_sources").insert(v) : await s.sb.from("document_sources").delete().match(v);
  if (error?.code === "23505") return; // já estava ligada
  if (error?.code === "23503") throw new Aviso(SUMIU);
  certo({ data: 1, error });
}
/** O que a IA lê ao ajudar num documento. */
export async function contextoDoDocumento(alvo: unknown) {
  if (!eUuid(alvo)) return "";
  const s = await sessao();
  const l = certo(await s.sb.from("document_sources").select("s:sources(name,content,status)").eq("workspace_id", s.ws).eq("document_id", alvo).limit(10)) as unknown as { s: { name: string; content: string; status: string } }[];
  return l.filter((x) => x.s.content).map((x) => `<fonte nome="${x.s.name}">\n${x.s.content.slice(0, 8000)}\n</fonte>`).join("\n");
}
export async function cobrarTexto() { exigirIA(); const s = await quemEscreve(); await limitar(`texto:${s.eu}`, 20, 60); return cobrar(s, { tipo: "document", valor: CUSTO_TEXTO }); }

export async function adicionarFonte(e: { nome: string; tipo: Fonte["tipo"]; local: string; projetoId?: string }) {
  const s = await quemEscreve(), v = validar(z.object({ nome: texto("o nome da fonte", 80), tipo: z.enum(["arquivo", "site", "texto"]), projetoId: idOuNada, local: texto(e.tipo === "site" ? "o endereço" : e.tipo === "texto" ? "o texto" : "o arquivo", 8000) }), e);
  await limitar(`fonte:${s.eu}`, 15, 60);
  const base = { workspace_id: s.ws, created_by: s.eu, name: v.nome, kind: v.tipo, project_id: await meuProjeto(s, v.projetoId) };
  let resto: { location: string; content: string; file_id?: string };
  if (v.tipo === "site") resto = { location: v.local, content: await lerSite(v.local) };
  else if (v.tipo === "texto") resto = { location: v.local.slice(0, 200), content: v.local };
  else {
    const f = await textoDoArquivo(s.ws, validar(uuid, v.local));
    if (!f.texto) throw new Aviso(f.pdf ? "Este PDF não tem texto para ler. Ele pode ser uma foto da página." : "Só documentos, PDFs e arquivos de texto viram fonte.");
    resto = { location: f.nome, content: f.texto, file_id: v.local };
  }
  certo({ data: 1, error: (await semRestricao().from("sources").insert({ ...base, ...resto })).error });
}
export async function atualizarFonte(alvo: string) {
  const s = await quemEscreve(), db = semRestricao();
  await limitar(`fonte:${s.eu}`, 15, 60);
  const f = certo(await s.sb.from("sources").select("id,kind,location").eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).maybeSingle()) as { id: string; kind: string; location: string } | null;
  if (!f || f.kind !== "site") throw new Aviso(SUMIU);
  const gravar = async (campos: object) => db.from("sources").update(campos).eq("id", f.id);
  try { await gravar({ content: await lerSite(f.location), status: "pronta", synced_at: new Date().toISOString() }); } catch (erro) { await gravar({ status: "erro" }); throw erro; }
}
export async function excluirFonte(alvo: string) { const s = await quemEscreve(); mudou(await s.sb.from("sources").delete().eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id")); }

export async function salvarPrompt(e: { id?: string; titulo: string; categoria: string; texto: string }) {
  const s = await quemEscreve(), v = validar(z.object({ id: uuid.optional(), titulo: texto("o título", 80), categoria: texto("a categoria", 40), texto: texto("o texto", 4000) }), e);
  const campos = { title: v.titulo, category: v.categoria, body: v.texto };
  mudou(v.id ? await s.sb.from("prompts").update(campos).eq("workspace_id", s.ws).eq("id", v.id).select("id") : await s.sb.from("prompts").insert({ ...campos, workspace_id: s.ws }).select("id"));
}
export const favoritarPrompt = async (alvo: string) => favoritar("prompt", alvo);
export async function usarPrompt(alvo: string) { const s = await sessao(); certo({ data: 1, error: (await s.sb.rpc("use_prompt", { p_id: validar(uuid, alvo) })).error }); }
export async function excluirPrompt(alvo: string) { const s = await quemEscreve(); mudou(await s.sb.from("prompts").delete().eq("workspace_id", s.ws).eq("id", validar(uuid, alvo)).select("id")); }

const fPapel = z.enum(["admin", "membro", "leitor"]).catch("membro");
/** Diz se o e-mail saiu na hora. */
export async function convidar(email: string, papel: string) {
  const s = await quemAdministra(), para = validar(formaEmail, email), role = validar(fPapel, papel), db = semRestricao();
  await limitar(`convite:${s.ws}`, 20, 3600);
  // Convites vencidos não ocupam lugar nem impedem um novo.
  await db.from("invitations").delete().eq("workspace_id", s.ws).is("accepted_at", null).lt("expires_at", new Date().toISOString());
  const lista = await lerEquipe(s);
  if (lista.some((p) => p.email.toLowerCase() === para)) throw new Aviso("Esta pessoa já está na equipe.");
  if (lista.length >= s.espaco.seat_limit) throw new Aviso(s.espaco.seat_limit === 1 ? "O plano Grátis é para uma pessoa. Mude de plano em Cobrança para convidar." : `Seu plano tem ${s.espaco.seat_limit} lugares, todos ocupados.`);
  const codigo = randomBytes(24).toString("base64url");
  const r = await db.from("invitations").insert({ workspace_id: s.ws, email: para, role, invited_by: s.eu, token_hash: createHash("sha256").update(codigo).digest("hex") });
  if (r.error?.code === "23505") throw new Aviso("Esta pessoa já foi convidada.");
  certo({ data: 1, error: r.error });
  const quem = (await conta()).nome;
  return enviarEmail({ para, assunto: `${quem} convidou você para ${s.espaco.name}`, titulo: `Entre em ${s.espaco.name}`, texto: `${quem} quer trabalhar com você no Dashboard White. O convite vale por 7 dias.`, botao: { texto: "Aceitar convite", href: `${amb.site}/convite/${codigo}` } });
}
export async function mudarPapel(alvo: string, papel: string) {
  const s = await quemAdministra(), id = validar(uuid, alvo), role = validar(fPapel, papel);
  const m = certo(await s.sb.from("memberships").update({ role }).eq("workspace_id", s.ws).eq("id", id).select("id"));
  if (!m.length) mudou(await semRestricao().from("invitations").update({ role }).eq("workspace_id", s.ws).eq("id", id).is("accepted_at", null).select("id"));
}
export async function removerPessoa(alvo: string) {
  const s = await sessao(), id = validar(uuid, alvo);
  const m = certo(await s.sb.from("memberships").delete().eq("workspace_id", s.ws).eq("id", id).select("id"));
  if (!m.length) mudou(await s.sb.from("invitations").delete().eq("workspace_id", s.ws).eq("id", id).select("id"));
}
export async function lerAvisos() { const s = await sessao(); certo({ data: 1, error: (await s.sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("workspace_id", s.ws).is("read_at", null)).error }); }
export async function salvarConta(e: Partial<Pick<Conta, "nome" | "espaco" | "idioma">> & { avisos?: Partial<Conta["avisos"]> }) {
  const s = await sessao(), liga = z.boolean().optional();
  const v = validar(z.object({ nome: texto("seu nome", 80).optional(), espaco: texto("o nome do espaço", 80).optional(), idioma: z.enum(["pt", "en", "es"]).optional(), avisos: z.object({ semanal: liga, creditos: liga, equipe: liga }).optional() }), e);
  const perfil = { full_name: v.nome, language: v.idioma, ...(v.avisos ? { notify: { ...(await conta()).avisos, ...JSON.parse(JSON.stringify(v.avisos)) } } : {}) };
  if (v.nome !== undefined || v.idioma || v.avisos) mudou(await s.sb.from("profiles").update(perfil).eq("id", s.eu).select("id"));
  if (v.espaco !== undefined && v.espaco !== s.espaco.name) mudou(await (await quemAdministra()).sb.from("workspaces").update({ name: v.espaco }).eq("id", s.ws).select("id"));
}
/** Foto de perfil: o navegador manda uma versão pequena, em base64. Vazio tira a foto. */
export async function salvarFoto(dados: string) {
  const s = await sessao();
  await limitar(`foto:${s.eu}`, 10, 300);
  const antiga = await fotoDe(s.eu), nova = dados ? await guardarFoto(s.eu, dados) : null;
  mudou(await semRestricao().from("profiles").update({ avatar_path: nova }).eq("id", s.eu).select("id"));
  if (antiga) await apagarFoto(antiga);
}
export async function pedirAjuda(t: string) {
  const s = await sessao(), v = validar(texto("sua mensagem", 5000), t);
  await limitar(`ajuda:${s.eu}`, 5, 3600);
  certo({ data: 1, error: (await s.sb.from("support_requests").insert({ workspace_id: s.ws, body: v })).error });
  const para = amb.suporte ?? (producao ? undefined : "suporte@dashboard-white.test");
  if (para) await enviarEmail({ para, assunto: `Pedido de ajuda de ${s.email}`, titulo: "Pedido de ajuda", texto: `De: ${s.email}\nEspaço: ${s.espaco.name}\n\n${v}` });
}
