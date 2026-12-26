export async function GET() {
  return Response.json({
    appName: 'MIRADO ERP API',
    version: '2.1.0 (Next.js 16 App Router API Routes)',
    endpoints: [
      { method: 'POST', path: '/api/auth/login', description: 'Autentica usuário e retorna Tokens JWT Access + Refresh' },
      { method: 'POST', path: '/api/auth/refresh', description: 'Renova token Access expirado usando o Refresh Token' },
      { method: 'GET', path: '/api/auth/callback', description: 'Callback OAuth Supabase SSR' },
      { method: 'GET', path: '/api/auth/profile', description: 'Recupera perfil do usuário autenticado' },
      { method: 'GET', path: '/api/clients', description: 'Listar clientes com paginação, filtros e criptografia LGPD' },
      { method: 'POST', path: '/api/clients', description: 'Criar novo cliente (criptografa CPF/CNPJ sob LGPD)' },
      { method: 'GET', path: '/api/inventory', description: 'Gerenciar insumos de produção e níveis de estoque' },
      { method: 'POST', path: '/api/ocr/receipt', description: 'OCR via Gemini com validação por magic bytes, limite 10 MB e sanitização JSON' },
      { method: 'POST', path: '/api/financial/import', description: 'Importador bancário OFX, CSV e XLSX (limite 5 MB / 2.000 linhas)' },
      { method: 'GET', path: '/api/studio/image-proxy', description: 'Proxy seguro de imagens com bloqueio SSRF, magic bytes e nosniff' },
      { method: 'POST', path: '/api/studio/requests', description: 'Envio público de proposta do Studio 2D com validação segura de imagens' },
      { method: 'POST', path: '/api/stripe/checkout', description: 'Cria sessão Stripe Checkout (assinatura ou cobrança)' },
      { method: 'POST', path: '/api/stripe/webhook', description: 'Recebe eventos Stripe com verificação de assinatura' },
      { method: 'POST', path: '/api/email/send', description: 'Dispara e-mail transacional via Resend' },
    ],
  });
}
