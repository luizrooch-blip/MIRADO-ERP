"use strict";(()=>{var e={};e.id=8194,e.ids=[8194],e.modules={20399:e=>{e.exports=require("next/dist/compiled/next-server/app-page.runtime.prod.js")},30517:e=>{e.exports=require("next/dist/compiled/next-server/app-route.runtime.prod.js")},84770:e=>{e.exports=require("crypto")},92048:e=>{e.exports=require("fs")},55315:e=>{e.exports=require("path")},36326:e=>{e.exports=import("resend")},61461:(e,t,r)=>{r.a(e,async(e,a)=>{try{r.r(t),r.d(t,{originalPathname:()=>g,patchFetch:()=>l,requestAsyncStorage:()=>p,routeModule:()=>c,serverHooks:()=>m,staticGenerationAsyncStorage:()=>u});var o=r(49303),s=r(88716),n=r(60670),i=r(31824),d=e([i]);i=(d.then?(await d)():d)[0];let c=new o.AppRouteRouteModule({definition:{kind:s.x.APP_ROUTE,page:"/api/email/send/route",pathname:"/api/email/send",filename:"route",bundlePath:"app/api/email/send/route"},resolvedPagePath:"C:\\Users\\aline\\Downloads\\remix-ateli\xea-sagrado-erp\\src\\app\\api\\email\\send\\route.ts",nextConfigOutput:"",userland:i}),{requestAsyncStorage:p,staticGenerationAsyncStorage:u,serverHooks:m}=c,g="/api/email/send/route";function l(){return(0,n.patchFetch)({serverHooks:m,staticGenerationAsyncStorage:u})}a()}catch(e){a(e)}})},31824:(e,t,r)=>{r.a(e,async(e,a)=>{try{r.r(t),r.d(t,{POST:()=>d});var o=r(77776),s=r(77330),n=r(53768),i=e([s]);async function d(e){let{user:t,errorResponse:r}=(0,o.Ym)(e);if(r)return r;let a=(0,o.Zd)(t,["VENDEDOR","ADMIN"]);if(a)return a;try{let{to:t,template:r,data:a,subject:o,html:i}=await e.json();if(!t)return Response.json({success:!1,error:"Destinat\xe1rio (to) \xe9 obrigat\xf3rio."},{status:400});let d=o,l=i;if("welcome"===r){let e=(0,n._r)(a||{name:"Artes\xe3o",atelierName:"Ateli\xea Sagrado"});d=e.subject,l=e.html}else if("order_confirmation"===r){let e=(0,n.IW)(a||{clientName:"Cliente",orderNumber:"0001",totalFormatted:"R$ 0,00"});d=e.subject,l=e.html}else if("password_reset"===r){let e=(0,n.KE)(a||{resetCode:"REC-0000",email:String(t)});d=e.subject,l=e.html}else if("subscription_renewed"===r){let e=(0,n.lV)(a||{atelierName:"Ateli\xea Sagrado",cycleLabel:"Mensal",amountFormatted:"R$ 49,90",nextRenewalDate:"--/--/----"});d=e.subject,l=e.html}if(!d||!l)return Response.json({success:!1,error:"Informe um template v\xe1lido ou subject + html."},{status:400});let c=await (0,s.$g)({to:t,subject:d,html:l});return Response.json(c,{status:c.success?200:500})}catch(e){return Response.json({success:!1,error:e instanceof Error?e.message:"Erro ao processar envio de e-mail."},{status:500})}}s=(i.then?(await i)():i)[0],a()}catch(e){a(e)}})},77330:(e,t,r)=>{r.a(e,async(e,a)=>{try{r.d(t,{$g:()=>i,qv:()=>n});var o=r(36326),s=e([o]);o=(s.then?(await s)():s)[0];let d=null;function n(){let e=process.env.RESEND_API_KEY;return!!(e&&e.startsWith("re_"))}async function i(e){let t=n()?(d||(d=new o.Resend(process.env.RESEND_API_KEY)),d):null,r=process.env.RESEND_FROM_EMAIL||"Ateli\xea Sagrado ERP <onboarding@resend.dev>";if(!t)return{success:!0,provider:"sandbox",id:`sandbox_email_${Date.now()}`};try{let{data:a,error:o}=await t.emails.send({from:r,to:e.to,subject:e.subject,html:e.html,replyTo:e.replyTo});if(o)return{success:!1,provider:"resend",error:o.message};return{success:!0,provider:"resend",id:a?.id}}catch(e){return{success:!1,provider:"resend",error:e instanceof Error?e.message:"Erro ao enviar e-mail via Resend."}}}a()}catch(e){a(e)}})},53768:(e,t,r)=>{function a(e,t){return`
  <!doctype html>
  <html lang="pt-BR">
    <body style="margin:0;padding:24px;background-color:#FAF7F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#2A2420;">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid rgba(42,36,32,0.08);overflow:hidden;">
        <tr>
          <td style="padding:24px 28px;background:#0D111A;color:#FAF7F2;">
            <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#F0C76B;font-weight:700;">Ateli\xea Sagrado ERP</div>
            <h1 style="margin:6px 0 0;font-size:20px;font-family:Georgia,serif;color:#FFFFFF;">${e}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;font-size:14px;line-height:1.6;color:#2A2420;">
            ${t}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#FAF8F5;border-top:1px solid rgba(42,36,32,0.06);font-size:11px;color:#6B6258;">
            Ateli\xea Sagrado ERP • Gest\xe3o artesanal de alta precis\xe3o
          </td>
        </tr>
      </table>
    </body>
  </html>`}function o(e){return{subject:`Bem-vindo ao Ateli\xea Sagrado ERP, ${e.name}`,html:a("Sua oficina digital est\xe1 pronta",`<p>Ol\xe1 <strong>${e.name}</strong>,</p>
       <p>O ambiente do ateli\xea <strong>${e.atelierName}</strong> foi provisionado com sucesso.</p>
       <p>Agora voc\xea pode gerenciar insumos, ficha t\xe9cnica de pe\xe7as sacras, or\xe7amentos, ch\xe3o de f\xe1brica e fluxo financeiro em um s\xf3 lugar.</p>`)}}function s(e){return{subject:`Confirma\xe7\xe3o do Pedido #${e.orderNumber} — Ateli\xea Sagrado`,html:a(`Pedido #${e.orderNumber} Confirmado`,`<p>Ol\xe1 <strong>${e.clientName}</strong>,</p>
       <p>Recebemos e confirmamos o seu pedido <strong>#${e.orderNumber}</strong> no valor total de <strong>${e.totalFormatted}</strong>.</p>
       ${e.dueDate?`<p>Previs\xe3o de entrega artesanal: <strong>${e.dueDate}</strong>.</p>`:""}
       <p>Cada etapa de montagem e acabamento \xe9 acompanhada com cuidado pela nossa bancada.</p>`)}}function n(e){return{subject:"Recupera\xe7\xe3o de Senha — Ateli\xea Sagrado ERP",html:a("C\xf3digo de Recupera\xe7\xe3o de Senha",`<p>Recebemos uma solicita\xe7\xe3o de redefini\xe7\xe3o de senha para <strong>${e.email}</strong>.</p>
       <div style="margin:20px 0;padding:16px;background:#FAF3E7;border:1px solid #DFCBB0;border-radius:12px;text-align:center;font-family:monospace;font-size:22px;font-weight:700;letter-spacing:0.15em;color:#8F651B;">
         ${e.resetCode}
       </div>
       <p style="font-size:12px;color:#6B6258;">Este c\xf3digo expira em 15 minutos. Se voc\xea n\xe3o solicitou, ignore este e-mail.</p>`)}}function i(e){return{subject:"Assinatura Confirmada — Ateli\xea Sagrado ERP",html:a("Assinatura Ativa e Renovada",`<p>Ol\xe1 <strong>${e.atelierName}</strong>,</p>
       <p>Confirmamos o pagamento da sua assinatura no ciclo <strong>${e.cycleLabel}</strong> (${e.amountFormatted}).</p>
       <p>Pr\xf3xima renova\xe7\xe3o prevista: <strong>${e.nextRenewalDate}</strong>.</p>`)}}r.d(t,{IW:()=>s,KE:()=>n,_r:()=>o,lV:()=>i})}};var t=require("../../../../webpack-runtime.js");t.C(e);var r=e=>t(t.s=e),a=t.X(0,[8948,6029],()=>r(61461));module.exports=a})();