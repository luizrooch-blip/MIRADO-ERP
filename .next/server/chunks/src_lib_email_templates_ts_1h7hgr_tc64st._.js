module.exports=[3395,a=>{"use strict";function b(a,b){return`
  <!doctype html>
  <html lang="pt-BR">
    <body style="margin:0;padding:24px;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#2A2420;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid rgba(42,36,32,0.08);overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;background:#0D111A;color:#FAF7F2;">
            <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#F0C76B;font-weight:700;">Ateli\xea Sagrado ERP</div>
            <h1 style="margin:6px 0 0;font-size:20px;font-family:Georgia,serif;color:#FFFFFF;">${a}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-size:14px;line-height:1.6;color:#2A2420;">
            ${b}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#FAF8F5;border-top:1px solid rgba(42,36,32,0.06);font-size:11px;color:#6B6258;">
            Ateli\xea Sagrado ERP • Gest\xe3o artesanal de alta precis\xe3o
          </td>
        </tr>
      </table>
    </body>
  </html>`}a.s(["B",0,function(a){return{subject:`Bem-vindo ao Ateli\xea Sagrado ERP, ${a.name}`,html:b("Sua oficina digital está pronta",`<p>Ol\xe1 <strong>${a.name}</strong>,</p>
       <p>O ambiente do ateli\xea <strong>${a.atelierName}</strong> foi provisionado com sucesso.</p>
       <p>Agora voc\xea pode gerenciar insumos, ficha t\xe9cnica de pe\xe7as sacras, or\xe7amentos, ch\xe3o de f\xe1brica e fluxo financeiro em um s\xf3 lugar.</p>`)}},"N",0,function(a){return{subject:"Recuperação de Senha — Ateliê Sagrado ERP",html:b("Código de Recuperação de Senha",`<p>Recebemos uma solicita\xe7\xe3o de redefini\xe7\xe3o de senha para <strong>${a.email}</strong>.</p>
       <div style="margin:20px 0;padding:16px;background:#FAF3E7;border:1px solid #DFCBB0;border-radius:12px;text-align:center;font-family:monospace;font-size:22px;font-weight:700;letter-spacing:0.15em;color:#8F651B;">
         ${a.resetCode}
       </div>
       <p style="font-size:12px;color:#6B6258;">Este c\xf3digo expira em 15 minutos. Se voc\xea n\xe3o solicitou, ignore este e-mail.</p>`)}},"d",0,function(a){return{subject:`Confirma\xe7\xe3o do Pedido #${a.orderNumber} — Ateli\xea Sagrado`,html:b(`Pedido #${a.orderNumber} Confirmado`,`<p>Ol\xe1 <strong>${a.clientName}</strong>,</p>
       <p>Recebemos e confirmamos o seu pedido <strong>#${a.orderNumber}</strong> no valor total de <strong>${a.totalFormatted}</strong>.</p>
       ${a.dueDate?`<p>Previs\xe3o de entrega artesanal: <strong>${a.dueDate}</strong>.</p>`:""}
       <p>Cada etapa de montagem e acabamento \xe9 acompanhada com cuidado pela nossa bancada.</p>`)}},"h",0,function(a){return{subject:"Assinatura Confirmada — Ateliê Sagrado ERP",html:b("Assinatura Ativa e Renovada",`<p>Ol\xe1 <strong>${a.atelierName}</strong>,</p>
       <p>Confirmamos o pagamento da sua assinatura no ciclo <strong>${a.cycleLabel}</strong> (${a.amountFormatted}).</p>
       <p>Pr\xf3xima renova\xe7\xe3o prevista: <strong>${a.nextRenewalDate}</strong>.</p>`)}}])}];

//# sourceMappingURL=src_lib_email_templates_ts_1h7hgr_tc64st._.js.map