import { GoogleGenAI } from '@google/genai';
import { authenticateRequestAsync, checkPermission, checkSubscriptionAccessAsync } from '../../../../lib/server/erp-backend';
import { recordAuditLogAsync } from '../../../../lib/server/erp-supabase';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  sanitizeOcrReceiptPayload,
  validateBase64Upload,
} from '../../../../lib/security/fileValidation';

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024; // 10 MB decoded limit

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'purchases', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { imageBase64 } = await request.json().catch(() => ({}));
  const validatedFile = validateBase64Upload(imageBase64, {
    allowedMimeTypes: ALLOWED_RECEIPT_MIME_TYPES,
    maxBytes: MAX_RECEIPT_BYTES,
  });
  if (!validatedFile.ok || !validatedFile.mimeType || !validatedFile.rawBase64) {
    const status = validatedFile.code === 'TOO_LARGE' ? 413 : 400;
    return Response.json(
      { error: validatedFile.code || 'INVALID_FILE', message: validatedFile.message || 'Arquivo inválido.' },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { mimeType, rawBase64 } = validatedFile;

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    return Response.json(
      {
        error: 'INTEGRATION_NOT_CONFIGURED',
        message:
          'Leitura automática de comprovantes (OCR) não está configurada. Defina a variável GEMINI_API_KEY no servidor para habilitar o processamento real.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const mediaBlock = mimeType.startsWith('image/')
      ? { type: 'image' as const, mime_type: mimeType, data: rawBase64 }
      : { type: 'document' as const, mime_type: mimeType, data: rawBase64 };

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: [
        mediaBlock,
        {
          type: 'text',
          text:
            'Analise esta foto de nota fiscal, recibo ou cupom de compra de materiais ou produtos para o nosso Ateliê. Extraia em formato JSON legível os dados com a seguinte estrutura de chaves exatas:\n' +
            '{\n' +
            '  "vendorName": "Nome do estabelecimento/fornecedor (string)",\n' +
            '  "date": "Data da compra em formato YYYY-MM-DD (string)",\n' +
            '  "totalAmount": Valor total pago (number),\n' +
            '  "category": "Uma das quatro categorias: \'materiais\', \'embalagens\', \'ferramentas\' ou \'indireto\' (string)",\n' +
            '  "items": [\n' +
            '    {\n' +
            '      "name": "Nome do item/material (string)",\n' +
            '      "quantity": Quantidade (number),\n' +
            '      "unit": "unidade" ou "grama" ou "pacote" (string),\n' +
            '      "unitPrice": Valor unitário (number),\n' +
            '      "totalPrice": Valor total do item (number)\n' +
            '    }\n' +
            '  ]\n' +
            '}\n' +
            'Retorne exclusivamente o JSON, sem markdown ou caracteres extras.',
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
      store: false,
    });

    const jsonText = interaction.output_text || '';
    const cleanJson = jsonText.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const rawParsed = JSON.parse(cleanJson);
    const parsedData = sanitizeOcrReceiptPayload(rawParsed);

    await recordAuditLogAsync(
      db,
      user.email,
      'OCR Recibo Efetuado',
      `Lido comprovante de ${parsedData.vendorName} no valor de R$ ${parsedData.totalAmount.toFixed(2)}`,
      tenantId
    );
    return Response.json(
      { success: true, data: parsedData },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return Response.json(
      {
        error: 'AI_OCR_ERROR',
        message: 'Falha ao processar o recibo via Inteligência Artificial. Verifique a nitidez do arquivo.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
