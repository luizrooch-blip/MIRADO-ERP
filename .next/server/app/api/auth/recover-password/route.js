"use strict";(()=>{var e={};e.id=5694,e.ids=[5694],e.modules={20399:e=>{e.exports=require("next/dist/compiled/next-server/app-page.runtime.prod.js")},30517:e=>{e.exports=require("next/dist/compiled/next-server/app-route.runtime.prod.js")},84770:e=>{e.exports=require("crypto")},92048:e=>{e.exports=require("fs")},55315:e=>{e.exports=require("path")},36326:e=>{e.exports=import("resend")},88493:(e,a,r)=>{r.a(e,async(e,t)=>{try{r.r(a),r.d(a,{originalPathname:()=>g,patchFetch:()=>p,requestAsyncStorage:()=>l,routeModule:()=>c,serverHooks:()=>m,staticGenerationAsyncStorage:()=>u});var o=r(49303),s=r(88716),n=r(60670),i=r(76885),d=e([i]);i=(d.then?(await d)():d)[0];let c=new o.AppRouteRouteModule({definition:{kind:s.x.APP_ROUTE,page:"/api/auth/recover-password/route",pathname:"/api/auth/recover-password",filename:"route",bundlePath:"app/api/auth/recover-password/route"},resolvedPagePath:"C:\\Users\\aline\\Downloads\\remix-ateli\xea-sagrado-erp\\src\\app\\api\\auth\\recover-password\\route.ts",nextConfigOutput:"",userland:i}),{requestAsyncStorage:l,staticGenerationAsyncStorage:u,serverHooks:m}=c,g="/api/auth/recover-password/route";function p(){return(0,n.patchFetch)({serverHooks:m,staticGenerationAsyncStorage:u})}t()}catch(e){t(e)}})},76885:(e,a,r)=>{r.a(e,async(e,t)=>{try{r.r(a),r.d(a,{POST:()=>c});var o=r(84770),s=r.n(o),n=r(77776),i=r(77330),d=r(53768),p=e([i]);async function c(e){let{email:a}=await e.json().catch(()=>({}));if(!a||"string"!=typeof a)return Response.json({error:"Bad Request",message:"E-mail \xe9 obrigat\xf3rio para recupera\xe7\xe3o de senha."},{status:400});let r=(0,n.zA)(),t=a.trim().toLowerCase(),o=r.users.find(e=>!0!==e.isDeleted&&e.email&&e.email.toLowerCase()===t),p="REC-"+s().randomBytes(3).toString("hex").toUpperCase(),c=Date.now()+9e5;if(r.passwordResetTokens=r.passwordResetTokens.filter(e=>e.email.toLowerCase()!==t),o){r.passwordResetTokens.push({email:t,userId:o.id,token:p,expiresAt:c,used:!1}),(0,n.ss)(r),(0,n.h3)(r,t,"Recupera\xe7\xe3o Solicitada","C\xf3digo de recupera\xe7\xe3o de senha gerado com validade de 15 minutos.",o.tenantId||"tenant_atelie_sagrado");try{let e=(0,d.KE)({resetCode:p,email:t});await (0,i.$g)({to:t,subject:e.subject,html:e.html})}catch{}}return Response.json({success:!0,message:`Se o e-mail ${t} estiver cadastrado no Ateli\xea Sagrado, voc\xea receber\xe1 as instru\xe7\xf5es de recupera\xe7\xe3o em sua caixa de entrada.`})}i=(p.then?(await p)():p)[0],t()}catch(e){t(e)}})},77330:(e,a,r)=>{r.a(e,async(e,t)=>{try{r.d(a,{$g:()=>i,qv:()=>n});var o=r(36326),s=e([o]);o=(s.then?(await s)():s)[0];let d=null;function n(){let e=process.env.RESEND_API_KEY;return!!(e&&e.startsWith("re_"))}async function i(e){let a=n()?(d||(d=new o.Resend(process.env.RESEND_API_KEY)),d):null,r=process.env.RESEND_FROM_EMAIL||"Ateli\xea Sagrado ERP <onboarding@resend.dev>";if(!a)return{success:!0,provider:"sandbox",id:`sandbox_email_${Date.now()}`};try{let{data:t,error:o}=await a.emails.send({from:r,to:e.to,subject:e.subject,html:e.html,replyTo:e.replyTo});if(o)return{success:!1,provider:"resend",error:o.message};return{success:!0,provider:"resend",id:t?.id}}catch(e){return{success:!1,provider:"resend",error:e instanceof Error?e.message:"Erro ao enviar e-mail via Resend."}}}t()}catch(e){t(e)}})},53768:(e,a,r)=>{function t(e,a){return`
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
            ${a}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#FAF8F5;border-top:1px solid rgba(42,36,32,0.06);font-size:11px;color:#6B6258;">
            Ateli\xea Sagrado ERP • Gest\xe3o artesanal de alta precis\xe3o
          </td>
        </tr>
      </table>
    </body>
  </html>`}function o(e){return{subject:`Bem-vindo ao Ateli\xea Sagrado ERP, ${e.name}`,html:t("Sua oficina digital est\xe1 pronta",`<p>Ol\xe1 <strong>${e.name}</strong>,</p>
       <p>O ambiente do ateli\xea <strong>${e.atelierName}</strong> foi provisionado com sucesso.</p>
       <p>Agora voc\xea pode gerenciar insumos, ficha t\xe9cnica de pe\xe7as sacras, or\xe7amentos, ch\xe3o de f\xe1brica e fluxo financeiro em um s\xf3 lugar.</p>`)}}function s(e){return{subject:`Confirma\xe7\xe3o do Pedido #${e.orderNumber} — Ateli\xea Sagrado`,html:t(`Pedido #${e.orderNumber} Confirmado`,`<p>Ol\xe1 <strong>${e.clientName}</strong>,</p>
       <p>Recebemos e confirmamos o seu pedido <strong>#${e.orderNumber}</strong> no valor total de <strong>${e.totalFormatted}</strong>.</p>
       ${e.dueDate?`<p>Previs\xe3o de entrega artesanal: <strong>${e.dueDate}</strong>.</p>`:""}
       <p>Cada etapa de montagem e acabamento \xe9 acompanhada com cuidado pela nossa bancada.</p>`)}}function n(e){return{subject:"Recupera\xe7\xe3o de Senha — Ateli\xea Sagrado ERP",html:t("C\xf3digo de Recupera\xe7\xe3o de Senha",`<p>Recebemos uma solicita\xe7\xe3o de redefini\xe7\xe3o de senha para <strong>${e.email}</strong>.</p>
       <div style="margin:20px 0;padding:16px;background:#FAF3E7;border:1px solid #DFCBB0;border-radius:12px;text-align:center;font-family:monospace;font-size:22px;font-weight:700;letter-spacing:0.15em;color:#8F651B;">
         ${e.resetCode}
       </div>
       <p style="font-size:12px;color:#6B6258;">Este c\xf3digo expira em 15 minutos. Se voc\xea n\xe3o solicitou, ignore este e-mail.</p>`)}}function i(e){return{subject:"Assinatura Confirmada — Ateli\xea Sagrado ERP",html:t("Assinatura Ativa e Renovada",`<p>Ol\xe1 <strong>${e.atelierName}</strong>,</p>
       <p>Confirmamos o pagamento da sua assinatura no ciclo <strong>${e.cycleLabel}</strong> (${e.amountFormatted}).</p>
       <p>Pr\xf3xima renova\xe7\xe3o prevista: <strong>${e.nextRenewalDate}</strong>.</p>`)}}r.d(a,{IW:()=>s,KE:()=>n,_r:()=>o,lV:()=>i})}};var a=require("../../../../webpack-runtime.js");a.C(e);var r=e=>a(a.s=e),t=a.X(0,[8948,6029],()=>r(88493));module.exports=t})();