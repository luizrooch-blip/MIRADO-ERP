export type RbacModuleId =
  | 'dashboard'
  | 'inventory'
  | 'purchases'
  | 'products'
  | 'pricing'
  | 'clients'
  | 'quotes'
  | 'studio'
  | 'orders'
  | 'production'
  | 'financial'
  | 'team'
  | 'settings';

export type RbacActionId = 'view' | 'create' | 'edit' | 'delete' | 'approve';

export type RbacPresetId =
  | 'admin'
  | 'manager'
  | 'commercial'
  | 'stockist'
  | 'production'
  | 'financial'
  | 'custom';

export type RbacMatrix = Record<RbacModuleId, Record<RbacActionId, boolean>>;

export const RBAC_MODULES: Array<{ id: RbacModuleId; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'inventory', label: 'Estoque' },
  { id: 'purchases', label: 'Compras' },
  { id: 'products', label: 'Produtos' },
  { id: 'pricing', label: 'Precificação' },
  { id: 'clients', label: 'Clientes' },
  { id: 'quotes', label: 'Orçamentos' },
  { id: 'studio', label: 'Studio 2D' },
  { id: 'orders', label: 'Pedidos' },
  { id: 'production', label: 'Produção' },
  { id: 'financial', label: 'Financeiro' },
  { id: 'team', label: 'Equipe' },
  { id: 'settings', label: 'Configurações' },
];

export const RBAC_ACTIONS: Array<{ id: RbacActionId; label: string }> = [
  { id: 'view', label: 'Visualizar' },
  { id: 'create', label: 'Criar' },
  { id: 'edit', label: 'Editar' },
  { id: 'delete', label: 'Excluir' },
  { id: 'approve', label: 'Aprovar' },
];

export const RBAC_PRESET_LABELS: Record<RbacPresetId, string> = {
  admin: 'Administrador',
  manager: 'Gerente',
  commercial: 'Comercial',
  stockist: 'Estoquista',
  production: 'Produção',
  financial: 'Financeiro',
  custom: 'Personalizado',
};

function makeEmptyMatrix(fill = false): RbacMatrix {
  const m = {} as RbacMatrix;
  for (const mod of RBAC_MODULES) {
    m[mod.id] = {
      view: fill,
      create: fill,
      edit: fill,
      delete: fill,
      approve: fill,
    };
  }
  return m;
}

export function buildRbacPresetMatrix(preset: RbacPresetId): RbacMatrix {
  if (preset === 'admin') return makeEmptyMatrix(true);

  const m = makeEmptyMatrix(false);
  m.dashboard.view = true;

  if (preset === 'manager') {
    for (const mod of RBAC_MODULES) {
      if (mod.id === 'settings' || mod.id === 'team') {
        m[mod.id] = { view: true, create: false, edit: false, delete: false, approve: false };
      } else {
        m[mod.id] = { view: true, create: true, edit: true, delete: false, approve: true };
      }
    }
    return m;
  }

  if (preset === 'commercial') {
    m.clients = { view: true, create: true, edit: true, delete: false, approve: false };
    m.quotes = { view: true, create: true, edit: true, delete: false, approve: true };
    m.studio = { view: true, create: true, edit: true, delete: false, approve: false };
    m.orders = { view: true, create: true, edit: false, delete: false, approve: false };
    m.products.view = true;
    m.pricing.view = true;
    m.inventory.view = true;
    return m;
  }

  if (preset === 'stockist') {
    m.inventory = { view: true, create: true, edit: true, delete: false, approve: true };
    m.purchases = { view: true, create: true, edit: true, delete: false, approve: false };
    m.products.view = true;
    m.studio.view = true;
    m.production.view = true;
    return m;
  }

  if (preset === 'production') {
    m.production = { view: true, create: true, edit: true, delete: false, approve: true };
    m.orders = { view: true, create: false, edit: true, delete: false, approve: false };
    m.products.view = true;
    m.inventory.view = true;
    m.studio.view = true;
    return m;
  }

  if (preset === 'financial') {
    m.financial = { view: true, create: true, edit: true, delete: false, approve: true };
    m.pricing = { view: true, create: true, edit: true, delete: false, approve: true };
    m.quotes.view = true;
    m.orders.view = true;
    m.purchases.view = true;
    return m;
  }

  return m;
}
