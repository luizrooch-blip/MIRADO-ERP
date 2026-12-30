import type { Metadata } from 'next';
import {
  LegalDocumentLayout,
  type LegalSection,
} from '../../components/legal/LegalDocumentLayout';

export const metadata: Metadata = {
  title: 'Termos de Uso — MIRADO ERP',
  description:
    'Condições de uso da plataforma MIRADO — ERP & Ateliê Católico, incluindo período de teste, planos, responsabilidades e uso aceitável.',
};

const TERMS_SECTIONS: LegalSection[] = [
  {
    number: '1',
    title: 'Sobre o serviço',
    paragraphs: [
      'O MIRADO — ERP & Ateliê Católico é uma plataforma online de gestão voltada a pequenos ateliês de produtos artesanais, religiosos e personalizados. O sistema integra cadastro de clientes, estoque de insumos, compras, produtos, precificação, orçamentos, pedidos, chão de fábrica, financeiro e controladoria gerencial, relatórios e Studio 2D.',
      'Ao criar uma conta ou utilizar a plataforma, você concorda integralmente com estes Termos de Uso e com a nossa Política de Privacidade.',
    ],
  },
  {
    number: '2',
    title: 'Cadastro e responsabilidade pela conta',
    paragraphs: [
      'Você se compromete a fornecer informações verdadeiras e mantê-las atualizadas, além de zelar pela confidencialidade das credenciais de acesso sua e dos colaboradores convidados para o seu ambiente.',
      'Todas as ações realizadas com suas credenciais são de sua responsabilidade. Caso suspeite de uso indevido ou acesso não autorizado, altere sua senha imediatamente e entre em contato pelo e-mail informado ao final destes termos.',
    ],
  },
  {
    number: '3',
    title: 'Período de teste, planos e pagamento',
    paragraphs: [
      'O MIRADO ERP oferece acesso por assinatura nos ciclos disponíveis na página de planos (Mensal, Trimestral, Semestral ou Anual), com possibilidade de período de teste gratuito de 20 dias conforme informado no momento do cadastro.',
    ],
    bullets: [
      {
        label: 'Processamento de pagamentos',
        text: 'cobranças e renovações são processadas pelo nosso parceiro Stripe. Não armazenamos dados completos de cartão de crédito em nossos servidores.',
      },
      {
        label: 'Renovação e cancelamento',
        text: 'você pode gerenciar ou cancelar sua assinatura a qualquer momento diretamente em Configurações → Assinatura & Plano. O cancelamento interrompe cobranças futuras e preserva seus dados conforme a legislação aplicável.',
      },
      {
        label: 'Alteração de plano ou ciclo',
        text: 'eventuais upgrades, downgrades ou reativações seguem as condições exibidas na tela de assinatura no momento da contratação.',
      },
    ],
  },
  {
    number: '4',
    title: 'Seus dados e conteúdo',
    paragraphs: [
      'Todos os dados cadastrais, financeiros, fichas técnicas, orçamentos, pedidos, logotipos e imagens enviados por você continuam sendo de sua exclusiva propriedade.',
      'Ao utilizar o MIRADO ERP, você concede à plataforma apenas a licença técnica necessária para armazenar, processar, exibir e gerar os documentos solicitados por você dentro do seu ambiente isolado.',
    ],
  },
  {
    number: '5',
    title: 'Uso aceitável',
    paragraphs: [
      'Ao utilizar a plataforma, você concorda em não praticar atos que comprometam a lei, a segurança do serviço ou os direitos de terceiros. Em especial, é proibido:',
    ],
    bullets: [
      { text: 'Publicar ou armazenar conteúdo ilegal, ofensivo ou que viole direitos autorais e de imagem.' },
      { text: 'Tentar acessar, enumerar ou interferir nos dados de outros ateliês.' },
      { text: 'Explorar falhas, realizar engenharia reversa ou sobrecarregar intencionalmente a infraestrutura.' },
    ],
  },
  {
    number: '6',
    title: 'Studio 2D e imagens de personalização',
    paragraphs: [
      'Você é integralmente responsável pelas fotografias, artes, nomes, frases e logotipos carregados no Studio 2D e nos cadastros do sistema, bem como por obter as autorizações necessárias de clientes ou titulares de direitos.',
    ],
  },
  {
    number: '7',
    title: 'Cálculos gerenciais, precificação e financeiro',
    paragraphs: [
      'As ferramentas de precificação, fluxo de caixa, margens, alertas e Demonstrativo Gerencial do Resultado (DRE) têm finalidade de apoio à gestão interna do ateliê.',
      'Os valores apurados dependem da precisão dos dados lançados pelo próprio usuário e não substituem contabilidade oficial, apuração fiscal ou orientação jurídica especializada.',
    ],
  },
  {
    number: '8',
    title: 'Serviços de terceiros',
    paragraphs: [
      'Algumas funcionalidades dependem de serviços externos confiáveis, como hospedagem, banco de dados, envio de e-mails, processamento de pagamentos e leitura assistida (OCR) de comprovantes. Eventuais indisponibilidades pontuais desses serviços podem afetar temporariamente os recursos vinculados a eles.',
    ],
  },
  {
    number: '9',
    title: 'Limitação de responsabilidade',
    paragraphs: [
      'O MIRADO ERP é fornecido no estado em que se encontra (“como está”). Empregamos boas práticas técnicas para manter estabilidade, integridade e segurança dos dados, mas não garantimos funcionamento ininterrupto nem nos responsabilizamos por lucros cessantes ou danos indiretos decorrentes de uso inadequado, lançamentos incorretos ou indisponibilidade externa.',
    ],
  },
  {
    number: '10',
    title: 'Alterações destes termos',
    paragraphs: [
      'Podemos atualizar estes Termos de Uso periodicamente para acompanhar evoluções da plataforma ou exigências legais. Mudanças relevantes serão refletidas na data de atualização no topo desta página e, quando cabível, comunicadas na própria plataforma ou por e-mail.',
    ],
  },
];

export default function TermsOfUsePage() {
  return (
    <LegalDocumentLayout
      title="Termos de Uso"
      updatedAt="30 de dezembro de 2026"
      activeDoc="terms"
      sections={TERMS_SECTIONS}
      contactEmail="artsllumos@gmail.com"
      contactIntro="Dúvidas sobre estes termos podem ser enviadas para"
    />
  );
}
