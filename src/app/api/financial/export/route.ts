import { authenticateRequestAsync, checkPermission, matchesTenant } from '../../../../lib/server/erp-backend';
import {
  getSupabaseDb,
  mapPayableRow,
  mapReceivableRow,
  mapTransactionRow,
  supabaseErrorResponse,
} from '../../../../lib/server/erp-supabase';

export async function GET(request: Request) {
  const { user, tenantId, db, errorResponse } = await authenticateRequestAsync(request);
  if (errorResponse) return errorResponse;
  const roleError = checkPermission(user, 'financial', 'view', ['VENDEDOR', 'ADMIN']);
  if (roleError) return roleError;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'transactions';
  const supabase = getSupabaseDb();

  let tenantName = db.tenants.find((t) => t.id === tenantId)?.name || 'atelie';
  if (supabase) {
    const { data: tRow } = await supabase.from('tenants').select('name').eq('id', tenantId).maybeSingle();
    if (tRow?.name) tenantName = tRow.name;
  }

  const sanitizedTenant = tenantName.toLowerCase().replace(/[^a-z0-9]/g, '_');
  const dateStr = new Date().toISOString().split('T')[0];

  let csvContent = '\uFEFF';
  let filename = `extrato-financeiro-${sanitizedTenant}-${dateStr}.csv`;

  if (type === 'payables') {
    let list: any[];
    if (supabase) {
      const { data, error } = await supabase.from('payables').select('*').eq('tenant_id', tenantId).eq('is_deleted', false);
      if (error) return supabaseErrorResponse('financial:export:payables', error);
      list = (data || []).map(mapPayableRow);
    } else {
      list = db.payables.filter((p) => matchesTenant(p, tenantId));
    }
    csvContent += 'ID;Descrição;Fornecedor;Categoria;Data Emissão;Data Vencimento;Valor (R$);Valor Pago (R$);Parcela;Status;Data Pagamento;Método;Observações\r\n';
    list.forEach((p) => {
      csvContent += `"${p.id}";"${String(p.description || '').replace(/"/g, '""')}";"${String(p.supplierName || '').replace(/"/g, '""')}";"${p.category}";"${p.issueDate}";"${p.dueDate}";${Number(p.amount).toFixed(2).replace('.', ',')};${Number(p.paidAmount || 0).toFixed(2).replace('.', ',')};"${p.installmentNumber}/${p.totalInstallments}";"${p.status}";"${p.paymentDate || ''}";"${p.paymentMethod || ''}";"${String(p.notes || '').replace(/"/g, '""')}"\r\n`;
    });
    filename = `contas-a-pagar-${sanitizedTenant}-${dateStr}.csv`;
  } else if (type === 'receivables') {
    let list: any[];
    if (supabase) {
      const { data, error } = await supabase.from('receivables').select('*').eq('tenant_id', tenantId).eq('is_deleted', false);
      if (error) return supabaseErrorResponse('financial:export:receivables', error);
      list = (data || []).map(mapReceivableRow);
    } else {
      list = db.receivables.filter((r) => matchesTenant(r, tenantId));
    }
    csvContent += 'ID;Descrição;Cliente;Pedido Ref;Categoria;Data Emissão;Data Vencimento;Valor (R$);Valor Recebido (R$);Parcela;Status;Data Recebimento;Método;Link Pagamento\r\n';
    list.forEach((r) => {
      csvContent += `"${r.id}";"${String(r.description || '').replace(/"/g, '""')}";"${String(r.clientName || '').replace(/"/g, '""')}";"${r.orderNumber || ''}";"${r.category}";"${r.issueDate}";"${r.dueDate}";${Number(r.amount).toFixed(2).replace('.', ',')};${Number(r.receivedAmount || 0).toFixed(2).replace('.', ',')};"${r.installmentNumber}/${r.totalInstallments}";"${r.status}";"${r.receiptDate || ''}";"${r.paymentMethod || ''}";"${r.paymentLink || ''}"\r\n`;
    });
    filename = `contas-a-receber-${sanitizedTenant}-${dateStr}.csv`;
  } else {
    let list: any[];
    if (supabase) {
      const { data, error } = await supabase
        .from('financial_transactions')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('is_deleted', false)
        .order('occurred_on', { ascending: false });
      if (error) return supabaseErrorResponse('financial:export:transactions', error);
      list = (data || []).map(mapTransactionRow);
    } else {
      list = db.transactions.filter((t) => matchesTenant(t, tenantId));
    }
    csvContent += 'ID;Tipo;Categoria;Contato / Cliente / Fornecedor;Valor (R$);Data;Método de Pagamento;Observações;Status Conciliação;Data Registro\r\n';
    list.forEach((t) => {
      csvContent += `"${t.id}";"${t.type === 'income' ? 'Entrada / Receita' : 'Saída / Despesa'}";"${t.category}";"${String(t.contactName || '').replace(/"/g, '""')}";${Number(t.value).toFixed(2).replace('.', ',')};"${t.date}";"${t.paymentMethod}";"${String(t.notes || '').replace(/"/g, '""')}";"${t.reconciled ? 'Conciliado' : 'Pendente'}";"${t.createdAt || ''}"\r\n`;
    });
  }

  return new Response(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
