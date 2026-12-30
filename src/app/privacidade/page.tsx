import type { Metadata } from 'next';
import {
  LegalDocumentLayout,
  type LegalSection,
} from '../../components/legal/LegalDocumentLayout';

export const metadata: Metadata = {
  title: 'Política de Privacidade — MIRADO ERP',
  description:
    'Como o MIRADO ERP coleta, protege e trata dados pessoais em conformidade com a LGPD (Lei nº 13.709/2018).',
};

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    number: '1',
    title: 'Quem somos',
    paragraphs: [
      'O MIRADO — ERP & Ateliê Católico é uma plataforma de gestão voltada a ateliês de produtos artesanais, religiosos e personalizados, reunindo estoque, precificação, orçamentos, pedidos, produção, financeiro gerencial e Studio 2D.',
      'Esta Política de Privacidade explica de forma clara quais dados tratamos, para quais finalidades e como protegemos essas informações, em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018).',
    ],
  },
  {
    number: '2',
    title: 'Quais dados coletamos',
    bullets: [
      {
        label: 'Dados de cadastro e conta',
        text: 'nome, e-mail, telefone/WhatsApp, nome ou razão social do ateliê, CPF/CNPJ (quando informado pelo usuário) e senha armazenada exclusivamente de forma protegida pelo serviço de autenticação.',
      },
      {
        label: 'Dados operacionais do ateliê',
        text: 'insumos, fornecedores, produtos, fichas técnicas, clientes, orçamentos, pedidos, tarefas de produção, movimentações financeiras, carteiras, categorias gerenciais, pró-labore e registros de auditoria inseridos por você ou por operadores autorizados.',
      },
      {
        label: 'Dados de cobrança da assinatura',
        text: 'o processamento de pagamentos de planos e assinaturas é realizado pelo nosso parceiro Stripe. Não armazenamos números completos de cartão de crédito ou códigos de segurança em nossos servidores.',
      },
      {
        label: 'Imagens e arquivos enviados',
        text: 'logotipos, fotos de produtos, imagens de referência enviadas no Studio 2D e comprovantes enviados para leitura assistida (OCR). Todo arquivo passa por validação de formato, assinatura real de bytes e limites de tamanho.',
      },
      {
        label: 'Registros técnicos e segurança',
        text: 'informações de autenticação, eventos de auditoria interna, data e hora de operações críticas e controles anti-duplicidade necessários para manter a integridade e a segurança do serviço.',
      },
    ],
  },
  {
    number: '3',
    title: 'Por que tratamos esses dados',
    paragraphs: [
      'Utilizamos os dados exclusivamente para viabilizar o funcionamento do MIRADO ERP: autenticar acessos, isolar o ambiente de cada ateliê, gerenciar sua assinatura, executar os cálculos de estoque, precificação, produção e controladoria financeira, enviar e-mails transacionais essenciais e responder eventuais solicitações enviadas ao nosso contato.',
      'Não vendemos, não alugamos e não compartilhamos seus dados pessoais ou os dados dos clientes do seu ateliê com terceiros para fins de marketing ou publicidade.',
    ],
  },
  {
    number: '4',
    title: 'Isolamento multi-tenant e proteção dos dados',
    paragraphs: [
      'Os registros de cada ateliê são isolados logicamente por identificador único de organização (tenant) com políticas de controle de acesso em nível de linha (Row Level Security — RLS) no banco de dados.',
      'A comunicação entre o navegador e o servidor ocorre por conexão criptografada (HTTPS). O acesso interno é controlado por autenticação e matriz de permissões por perfil (RBAC), permitindo que cada administrador defina o que cada colaborador pode visualizar ou editar.',
    ],
  },
  {
    number: '5',
    title: 'Provedores de infraestrutura e serviços',
    paragraphs: [
      'Para operar a plataforma com segurança e disponibilidade, contamos com provedores especializados que acessam dados somente na medida necessária para prestar seus respectivos serviços:',
    ],
    bullets: [
      {
        label: 'Supabase',
        text: 'banco de dados PostgreSQL gerenciado, autenticação de usuários e armazenamento de arquivos.',
      },
      {
        label: 'Vercel',
        text: 'hospedagem da aplicação web e execução das rotas de API.',
      },
      {
        label: 'Stripe',
        text: 'processamento seguro de pagamentos, assinaturas e renovações.',
      },
      {
        label: 'Resend',
        text: 'envio de e-mails transacionais (como confirmação, recuperação de senha e convites de equipe).',
      },
      {
        label: 'Google Gemini API',
        text: 'quando você utiliza voluntariamente o leitor automático (OCR) de comprovantes, a imagem enviada é processada para extrair campos estruturados (fornecedor, data, valor e itens) e preenchê-los no sistema.',
      },
    ],
  },
  {
    number: '6',
    title: 'Studio 2D e arquivos de personalização',
    paragraphs: [
      'As imagens enviadas no Studio 2D e na área de produtos são utilizadas apenas para montar pré-visualizações, gerar orçamentos e apoiar a confecção das peças do ateliê.',
      'O titular da conta é responsável por assegurar que possui autorização para utilizar fotografias, nomes ou logotipos de terceiros enviados à plataforma.',
    ],
  },
  {
    number: '7',
    title: 'Armazenamento local e cookies',
    paragraphs: [
      'Utilizamos cookies e armazenamento local do navegador estritamente necessários para manter sua sessão autenticada, preservar preferências visuais (como tema claro/escuro e organização da barra lateral) e assegurar continuidade no uso da interface.',
      'Não utilizamos rastreadores de publicidade comportamental de terceiros.',
    ],
  },
  {
    number: '8',
    title: 'Retenção e exclusão de dados',
    paragraphs: [
      'Os dados cadastrais e operacionais permanecem armazenados enquanto sua conta estiver ativa ou pelo prazo necessário ao cumprimento de obrigações legais e contratuais.',
      'Você pode exportar seus relatórios e solicitar a correção ou exclusão dos seus dados a qualquer momento pelo e-mail de contato informado ao final desta página.',
    ],
  },
  {
    number: '9',
    title: 'Seus direitos previstos na LGPD',
    paragraphs: [
      'Nos termos da LGPD, você tem direito a solicitar, a qualquer momento:',
    ],
    bullets: [
      { text: 'Confirmação da existência de tratamento e acesso aos seus dados.' },
      { text: 'Correção de dados incompletos, inexatos ou desatualizados.' },
      { text: 'Portabilidade ou exportação dos dados pertencentes à sua conta.' },
      { text: 'Anonimização, bloqueio ou exclusão de dados desnecessários ou tratados em desconformidade.' },
      { text: 'Revogação de consentimento, quando aplicável.' },
    ],
  },
  {
    number: '10',
    title: 'Atualizações desta política',
    paragraphs: [
      'Esta Política de Privacidade pode ser atualizada periodicamente para refletir melhorias no produto ou ajustes legais. Sempre que houver alteração relevante, a data de atualização no topo desta página será revisada.',
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalDocumentLayout
      title="Política de Privacidade"
      updatedAt="30 de dezembro de 2026"
      activeDoc="privacy"
      sections={PRIVACY_SECTIONS}
      contactEmail="artsllumos@gmail.com"
      contactIntro="Dúvidas sobre esta política ou solicitações relacionadas aos seus dados pessoais podem ser enviadas para"
    />
  );
}
