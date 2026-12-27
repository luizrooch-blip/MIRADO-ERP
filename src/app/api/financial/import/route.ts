import {
  authenticateRequestAsync,
  checkPermission,
  checkSubscriptionAccessAsync,
  saveDb,
  writeAuditLog,
} from '../../../../lib/server/erp-backend';
import {
  generateEntityId,
  getSupabaseDb,
  recordAuditLogAsync,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';
import { parseCsvLine, parseLocalizedNumber } from '../../../../utils/finance';
import { getTodayLocalIso, toDateIsoPrefix } from '../../../../utils/date';
import {
  ALLOWED_IMPORT_FILE_TYPES,
  estimateBase64DecodedBytes,
} from '../../../../lib/security/fileValidation';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;

export async function POST(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'create', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;
  const subError = await checkSubscriptionAccessAsync(db, tenantId);
  if (subError) return subError;

  const { fileType, fileContent } = await request.json().catch(() => ({}));
  const normalizedType = String(fileType || '').toLowerCase().trim();
  if (!normalizedType || typeof fileContent !== 'string' || !fileContent.trim()) {
    return Response.json(
      { error: 'Bad Request', message: 'Dados de importação incompletos.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!ALLOWED_IMPORT_FILE_TYPES.includes(normalizedType as (typeof ALLOWED_IMPORT_FILE_TYPES)[number])) {
    return Response.json(
      { error: 'INVALID_FILE_TYPE', message: 'Formato não suportado. Utilize OFX, CSV ou XLSX.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const cleanBase64 = fileContent.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    return Response.json(
      { error: 'INVALID_BASE64', message: 'Conteúdo do arquivo em formato inválido.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (estimateBase64DecodedBytes(cleanBase64) > MAX_IMPORT_BYTES) {
    return Response.json(
      { error: 'TOO_LARGE', message: 'O extrato excede o limite máximo de 5 MB.' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const importedTransactions: any[] = [];

  try {
    const contentBuffer = Buffer.from(cleanBase64, 'base64');
    if (contentBuffer.byteLength > MAX_IMPORT_BYTES) {
      return Response.json(
        { error: 'TOO_LARGE', message: 'O extrato excede o limite máximo de 5 MB.' },
        { status: 413, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const contentStr = contentBuffer.toString('utf8');
    if (normalizedType === 'ofx') {
      const transactionBlocks = contentStr.split('<STMTTRN>');
      transactionBlocks.shift();
      transactionBlocks.slice(0, MAX_IMPORT_ROWS).forEach((block) => {
        const dateMatch = block.match(/<DTPOSTED>(\d{8})/);
        const amountMatch = block.match(/<TRNAMT>([0-9.,+-]+)/);
        const memoMatch = block.match(/<MEMO>(.*)/) || block.match(/<NAME>(.*)/);

        if (amountMatch && memoMatch) {
          const rawAmount = parseLocalizedNumber(amountMatch[1], NaN);
          if (isNaN(rawAmount)) return;
          const memo = memoMatch[1].replace(/<[^>]+>/g, '').trim();
          let parsedDate = getTodayLocalIso();
          if (dateMatch) {
            const dStr = dateMatch[1].trim();
            parsedDate = `${dStr.substring(0, 4)}-${dStr.substring(4, 6)}-${dStr.substring(6, 8)}`;
          }
          importedTransactions.push({
            id: generateEntityId(),
            tenantId,
            type: rawAmount < 0 ? 'expense' : 'income',
            category: rawAmount < 0 ? 'Compra de Insumo (Extrato)' : 'Venda Geral (Extrato)',
            contactName: memo || 'Contato Não Identificado',
            value: Math.abs(rawAmount),
            date: parsedDate,
            paymentMethod: 'bank_slip',
            notes: 'Importado via Extrato OFX',
          });
        }
      });
    } else if (normalizedType === 'csv' || normalizedType === 'xlsx') {
      const lines = contentStr.split(/\r?\n/).slice(0, MAX_IMPORT_ROWS + 1);
      lines.forEach((line, index) => {
        if (index === 0 || !line.trim()) return;
        const columns = parseCsvLine(line);
        if (columns.length >= 3) {
          const rawDate = columns[0].trim();
          const description = columns[1].trim();
          const rawVal = parseLocalizedNumber(columns[2], NaN);
          if (!isNaN(rawVal)) {
            const formattedDate = toDateIsoPrefix(rawDate) || getTodayLocalIso();
            importedTransactions.push({
              id: generateEntityId(),
              tenantId,
              type: rawVal < 0 ? 'expense' : 'income',
              category: rawVal < 0 ? 'Insumos (CSV)' : 'Vendas (CSV)',
              contactName: description || 'Importado',
              value: Math.abs(rawVal),
              date: formattedDate,
              paymentMethod: 'pix',
              notes: 'Importação de Extrato CSV',
            });
          }
        }
      });
    }

    const supabase = getSupabaseDb();
    if (supabase) {
      if (importedTransactions.length > 0) {
        const rows = importedTransactions.map((t) => ({
          id: t.id,
          tenant_id: tenantId,
          type: t.type,
          category: t.category,
          contact_name: t.contactName,
          value: t.value,
          occurred_on: t.date,
          payment_method: t.paymentMethod,
          notes: t.notes,
        }));
        // Batch insert in chunks of 250
        for (let i = 0; i < rows.length; i += 250) {
          const { error } = await supabase
            .from('financial_transactions')
            .insert(rows.slice(i, i + 250));
          if (error) return supabaseErrorResponse('financial:import', error);
        }
      }
      await recordAuditLogAsync(
        db,
        user.email,
        'Importação financeira concluída',
        `Importados ${importedTransactions.length} lançamentos na unidade ${tenantId}`,
        tenantId
      );
      return Response.json(
        { success: true, count: importedTransactions.length, data: importedTransactions },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    importedTransactions.forEach((t) => {
      db.transactions.unshift({
        id: 'tr_imp_' + Date.now() + Math.random().toString(36).substring(2, 5),
        tenantId,
        type: t.type,
        category: t.category,
        contactName: t.contactName,
        value: t.value,
        date: t.date,
        paymentMethod: t.paymentMethod,
        notes: t.notes,
        createdAt: new Date().toISOString(),
      });
    });

    saveDb(db);
    writeAuditLog(
      db,
      user.email,
      'Importação financeira concluída',
      `Importados ${importedTransactions.length} lançamentos na unidade ${tenantId}`,
      tenantId
    );
    return Response.json(
      { success: true, count: importedTransactions.length, data: importedTransactions },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return Response.json(
      { error: 'ImportError', message: 'Ocorreu um erro ao processar o extrato. Verifique a codificação.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
