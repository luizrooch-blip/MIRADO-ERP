import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacidade" };
const quem = [
  ["Supabase", "guarda a conta, os textos e os arquivos"],
  ["Anthropic", "recebe as mensagens, os anexos e o contexto do projeto para a IA responder"],
  ["Stripe", "processa pagamentos; não vemos nem guardamos o cartão"],
  ["Resend", "envia os e-mails"],
  ["Vercel", "hospeda o app"],
];
export default function Page() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-base">
      <h1 className="wide text-xl font-semibold">Política de privacidade</h1>
      <p className="mt-2 mb-8 text-text-muted">Versão provisória, de 7 de dezembro de 2026. Será revisada antes do lançamento.</p>
      <h2 className="mt-8 mb-2 font-semibold">O que guardamos</h2>
      <p>Seu nome e e-mail, o que você cria ou envia e um registro de quantos créditos cada uso gastou. Usamos só os cookies necessários para manter você conectado.</p>
      <h2 className="mt-8 mb-2 font-semibold">Quem mais trata esses dados</h2>
      <ul className="grid grid-cols-1 gap-2">{quem.map(([n, t]) => <li key={n}><strong className="font-semibold">{n}:</strong> {t}.</li>)}</ul>
      <h2 className="mt-8 mb-2 font-semibold">Quem vê o que você cria</h2>
      <p>Conversas fora de projetos são só suas. O resto é visto por quem participa do mesmo espaço. Um documento com o link público ligado pode ser lido por quem tiver o endereço, até alguém desligá-lo.</p>
      <h2 className="mt-8 mb-2 font-semibold">Seus direitos</h2>
      <p>Você pode corrigir seus dados e excluir a conta em Configurações. Ao excluir, apagamos seu perfil e suas conversas. Se você estiver sozinho no espaço, apagamos tudo o que há nele. Textos e arquivos que você criou em um espaço com outras pessoas continuam com elas, sem o seu nome.</p>
    </main>
  );
}
