export type StatusProjeto = "ativo" | "pausado" | "concluido";
export type Proporcao = "1:1" | "4:3" | "16:9" | "9:16";
export type Papel = "admin" | "membro" | "leitor";
export type Idioma = "pt" | "en" | "es";
export type ModeloIA = "rapido" | "equilibrado" | "detalhado";

export type Projeto = { id: string; nome: string; sobre: string; status: StatusProjeto; progresso: number; favorito: boolean; arquivado: boolean; em: number };
export type OpcaoProjeto = { id: string; nome: string; arquivado: boolean };
/** id: o arquivo enviado. Links não têm. */
export type Anexo = { tipo: "arquivo" | "imagem" | "link"; nome: string; id?: string };
export type Mensagem = { id: string; autor: "pessoa" | "ia"; texto: string; em: number; anexos?: Anexo[]; interrompida?: boolean };
export type Conversa = { id: string; titulo: string; projetoId?: string; modelo: ModeloIA; fixada: boolean; minha: boolean; em: number; mensagens: Mensagem[] };
export type ResumoConversa = Omit<Conversa, "mensagens"> & { projeto?: string };
export type Imagem = { id: string; descricao: string; proporcao: Proporcao; projetoId?: string; favorita: boolean; semente: number; em: number };
export type TipoArquivo = "documento" | "pdf" | "imagem" | "planilha" | "audio" | "outro";
export type Arquivo = { id: string; nome: string; tipo: TipoArquivo; tamanho: number; projetoId?: string; em: number };
export type Versao = { numero: number; autor: string; titulo: string; texto: string; em: number };
export type Documento = { id: string; titulo: string; texto: string; revisao: number; em: number; versoes: Versao[]; fontes: string[]; codigo: string | null };
export type Fonte = { id: string; nome: string; tipo: "arquivo" | "site" | "texto"; local: string; projetoId?: string; status: "pronta" | "erro"; em: number };
export type Prompt = { id: string; titulo: string; categoria: string; texto: string; usos: number; favorito: boolean; autor: string };
export type Modelo = { id: string; titulo: string; tipo: "projeto" | "documento"; categoria: CategoriaModelo; descricao: string; texto: string };
export type CategoriaModelo = "Conteúdo" | "Vendas" | "Planejamento" | "Equipe";
export type Pessoa = { id: string; nome: string; email: string; papel: Papel; status: "ativa" | "convidada"; creditos: number; eu?: boolean; foto?: string };
export type Fatura = { id: string; em: number; centavos: number; status: "paga" | "aberta" | "cancelada"; link?: string };
export type Aviso = { id: string; titulo: string; texto: string; href: string; lido: boolean; em: number };
export type Conta = { nome: string; email: string; plano: string; papel: Papel; espaco: string; espacoId: string; espacos: { id: string; nome: string }[]; foto?: string; idioma: Idioma; duasEtapas: boolean; avisos: { semanal: boolean; creditos: boolean; equipe: boolean } };

export const nomesIA: Record<ModeloIA, string> = { rapido: "Rápido", equilibrado: "Equilibrado", detalhado: "Detalhado" };
export const custoIA: Record<ModeloIA, number> = { rapido: 5, equilibrado: 10, detalhado: 25 };
export const nomesIdioma: Record<Idioma, string> = { pt: "Português", en: "Inglês", es: "Espanhol" };
export const CUSTO_IMAGEM = 40;
export const CUSTO_TEXTO = 10;
export const LIMITE_ARQUIVO = 25 * 1024 ** 2;
export const nomesPapel: Record<Papel, string> = { admin: "Administra", membro: "Edita", leitor: "Só lê" };
export const nomesStatus: Record<StatusProjeto, string> = { ativo: "Ativo", pausado: "Pausado", concluido: "Concluído" };
export const nomeTipo: Record<TipoArquivo, string> = { documento: "Documento", pdf: "PDF", imagem: "Imagem", planilha: "Planilha", audio: "Áudio", outro: "Outro" };
export const nomesTipo: Record<TipoArquivo, string> = { documento: "Documentos", pdf: "PDFs", imagem: "Imagens", planilha: "Planilhas", audio: "Áudios", outro: "Outros" };
