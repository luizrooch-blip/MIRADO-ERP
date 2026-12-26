function wrapLayout(title: string, bodyHtml: string): string {
  return `
  <!doctype html>
  <html lang="pt-BR">
    <body style="margin:0;padding:24px;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1F1C18;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:20px;border:1px solid #EAE0CF;overflow:hidden;">
        <tr>
          <td style="padding:26px 28px;background:#1D1813;color:#FAF5EC;">
            <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#DEC087;font-weight:700;">MIRADO ERP</div>
            <h1 style="margin:8px 0 0;font-size:21px;font-family:Georgia,serif;color:#FFFFFF;font-weight:700;">${title}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-size:14px;line-height:1.65;color:#2E2821;">
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#FAF7F2;border-top:1px solid #EFE6D6;font-size:11px;color:#7A6E5F;">
            MIRADO ERP • Tecnologia, fé e propósito para ateliês católicos
          </td>
        </tr>
      </table>
    </body>
  </html>`;
}

function ctaButton(label: string, url: string): string {
  return `
    <p style="margin:24px 0 8px;">
      <a href="${url}" style="display:inline-block;padding:12px 24px;background:#B88E4A;color:#FFFFFF;text-decoration:none;border-radius:999px;font-weight:700;font-size:13px;">
        ${label} →
      </a>
    </p>`;
}

export function welcomeEmailTemplate(params: { name: string; atelierName: string }) {
  return {
    subject: `Bem-vindo ao MIRADO ERP, ${params.name}`,
    html: wrapLayout(
      'Seu ateliê digital está pronto',
      `<p>Olá <strong>${params.name}</strong>,</p>
       <p>O ambiente do ateliê <strong>${params.atelierName}</strong> foi provisionado com sucesso.</p>
       <p>Agora você pode gerenciar insumos em 3 unidades, fichas técnicas, orçamentos em PDF, chão de fábrica, Studio Virtual e financeiro em um único lugar.</p>`
    ),
  };
}

export function trialStartedEmailTemplate(params: {
  name: string;
  atelierName: string;
  trialEndsDate: string;
  appUrl: string;
}) {
  return {
    subject: `Seus 20 dias gratuitos no MIRADO começaram — ${params.atelierName}`,
    html: wrapLayout(
      'Seu período gratuito de 20 dias está ativo',
      `<p>Olá <strong>${params.name}</strong>,</p>
       <p>Boas-vindas ao <strong>MIRADO</strong>! O ambiente do ateliê <strong>${params.atelierName}</strong> já está liberado para você experimentar sem cobrança até <strong>${params.trialEndsDate}</strong>.</p>
       <ul style="padding-left:18px;margin:16px 0;color:#4A4136;">
         <li>Organize insumos em 3 unidades com custo médio automático</li>
         <li>Calcule precificação real com perdas técnicas e hora trabalhada</li>
         <li>Emita orçamentos em PDF e acompanhe o chão de fábrica Kanban</li>
         <li>Explore o Studio Virtual com o catálogo do seu ateliê</li>
       </ul>
       ${ctaButton('Acessar meu ateliê', params.appUrl)}
       <p style="font-size:12px;color:#7A6E5F;margin-top:16px;">Nenhuma cobrança é realizada durante os 20 dias gratuitos. Quando desejar continuar, basta escolher um plano em <a href="${params.appUrl}/planos" style="color:#9E7531;">${params.appUrl}/planos</a>.</p>`
    ),
  };
}

export function trialEndingSoonEmailTemplate(params: {
  atelierName: string;
  daysRemaining: number;
  trialEndsDate: string;
  plansUrl: string;
}) {
  const diasLabel = params.daysRemaining === 1 ? '1 dia' : `${params.daysRemaining} dias`;
  return {
    subject: `Faltam ${diasLabel} do seu período gratuito no MIRADO`,
    html: wrapLayout(
      `Restam ${diasLabel} do seu teste gratuito`,
      `<p>Olá <strong>${params.atelierName}</strong>,</p>
       <p>Seu período gratuito de 20 dias no MIRADO se encerra em <strong>${params.trialEndsDate}</strong>.</p>
       <p>Para continuar operando sem interrupções com todos os seus cadastros, orçamentos e histórico preservados, escolha o plano ideal para o seu ateliê.</p>
       ${ctaButton('Conhecer planos e assinar', params.plansUrl)}
       <p style="font-size:12px;color:#7A6E5F;margin-top:16px;">Seus dados nunca são apagados caso o período encerre antes da contratação.</p>`
    ),
  };
}

export function trialExpiredEmailTemplate(params: {
  atelierName: string;
  plansUrl: string;
}) {
  return {
    subject: 'Seu período gratuito de 20 dias no MIRADO chegou ao fim',
    html: wrapLayout(
      'Seu período gratuito chegou ao fim',
      `<p>Olá <strong>${params.atelierName}</strong>,</p>
       <p>Os 20 dias gratuitos do seu ambiente terminaram. O acesso operacional foi pausado temporariamente, mas <strong>todos os seus dados, configurações e histórico permanecem 100% preservados</strong>.</p>
       <p>Escolha um plano quando desejar para reativar seu ateliê imediatamente.</p>
       ${ctaButton('Conhecer planos e continuar', params.plansUrl)}`
    ),
  };
}

export function orderConfirmationEmailTemplate(params: {
  clientName: string;
  orderNumber: string;
  totalFormatted: string;
  dueDate?: string;
}) {
  return {
    subject: `Confirmação do Pedido #${params.orderNumber} — MIRADO`,
    html: wrapLayout(
      `Pedido #${params.orderNumber} Confirmado`,
      `<p>Olá <strong>${params.clientName}</strong>,</p>
       <p>Recebemos e confirmamos o seu pedido <strong>#${params.orderNumber}</strong> no valor total de <strong>${params.totalFormatted}</strong>.</p>
       ${params.dueDate ? `<p>Previsão de entrega artesanal: <strong>${params.dueDate}</strong>.</p>` : ''}
       <p>Cada etapa de montagem e acabamento é acompanhada com cuidado pela nossa bancada.</p>`
    ),
  };
}

export function passwordResetEmailTemplate(params: { resetCode: string; email: string }) {
  return {
    subject: 'Recuperação de Senha — MIRADO ERP',
    html: wrapLayout(
      'Código de Recuperação de Senha',
      `<p>Recebemos uma solicitação de redefinição de senha para <strong>${params.email}</strong>.</p>
       <div style="margin:20px 0;padding:16px;background:#FAF3E7;border:1px solid #DFCBB0;border-radius:12px;text-align:center;font-family:monospace;font-size:22px;font-weight:700;letter-spacing:0.15em;color:#8F651B;">
         ${params.resetCode}
       </div>
       <p style="font-size:12px;color:#6B6258;">Este código expira em 15 minutos. Se você não solicitou, ignore este e-mail.</p>`
    ),
  };
}

export function subscriptionRenewedEmailTemplate(params: {
  atelierName: string;
  cycleLabel: string;
  amountFormatted: string;
  nextRenewalDate: string;
}) {
  return {
    subject: 'Assinatura Confirmada — MIRADO ERP',
    html: wrapLayout(
      'Assinatura Ativa e Confirmada',
      `<p>Olá <strong>${params.atelierName}</strong>,</p>
       <p>Confirmamos o pagamento da sua assinatura no ciclo <strong>${params.cycleLabel}</strong> (${params.amountFormatted}).</p>
       <p>Todos os módulos do seu ateliê estão liberados. Próxima renovação prevista: <strong>${params.nextRenewalDate}</strong>.</p>`
    ),
  };
}

export function paymentFailedEmailTemplate(params: {
  atelierName: string;
  billingUrl: string;
}) {
  return {
    subject: 'Ação necessária: falha na cobrança da assinatura — MIRADO ERP',
    html: wrapLayout(
      'Não conseguimos confirmar seu pagamento',
      `<p>Olá <strong>${params.atelierName}</strong>,</p>
       <p>Houve uma falha ao processar a renovação da sua assinatura. Para evitar interrupções no seu ateliê, atualize a forma de pagamento ou regularize a fatura.</p>
       ${ctaButton('Regularizar assinatura', params.billingUrl)}
       <p style="font-size:12px;color:#7A6E5F;margin-top:16px;">Todos os seus dados permanecem seguros e preservados.</p>`
    ),
  };
}

export function subscriptionCanceledEmailTemplate(params: {
  atelierName: string;
  plansUrl: string;
}) {
  return {
    subject: 'Assinatura cancelada — MIRADO ERP',
    html: wrapLayout(
      'Sua assinatura foi cancelada',
      `<p>Olá <strong>${params.atelierName}</strong>,</p>
       <p>Confirmamos o cancelamento da sua assinatura. Seus dados, clientes, pedidos e histórico continuam <strong>100% preservados</strong> caso deseje reativar seu ambiente no futuro.</p>
       ${ctaButton('Ver planos para reativar', params.plansUrl)}`
    ),
  };
}
