import { IPermissionRepository } from '../../domain/repositories/IPermissionRepository';
import { UserAccount, UserRole, ResourcePermission, PlanId } from '../../domain/types/auth';

const ROLE_PERMISSIONS: Record<UserRole, ResourcePermission[]> = {
  admin: [
    'dashboard:read', 'inventory:read', 'inventory:write', 'purchases:read', 'purchases:write',
    'products:read', 'products:write', 'pricing:read', 'pricing:write', 'clients:read', 'clients:write',
    'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'production:read', 'production:write',
    'financial:read', 'financial:write', 'users:manage', 'settings:manage', 'subscription:manage', 'audit:read'
  ],
  moderator: [
    'dashboard:read', 'inventory:read', 'inventory:write', 'purchases:read', 'purchases:write',
    'products:read', 'products:write', 'pricing:read', 'pricing:write', 'clients:read', 'clients:write',
    'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'production:read', 'production:write',
    'financial:read', 'financial:write', 'audit:read'
  ],
  authenticated: [
    'dashboard:read', 'inventory:read', 'inventory:write', 'purchases:read', 'purchases:write',
    'products:read', 'products:write', 'pricing:read', 'clients:read', 'clients:write',
    'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'production:read', 'production:write'
  ],
  client: [
    'dashboard:read', 'products:read', 'quotes:read', 'quotes:write', 'orders:read'
  ],
  visitor: [
    'products:read'
  ]
};

function canManageBilling(user: UserAccount): boolean {
  // Strictly only the primary workspace owner manages the Stripe subscription.
  // Legacy offline single-user admins (isOwner === undefined) stay compatible.
  if (user.isOwner === true) return true;
  if (user.isOwner === false) return false;
  return user.role === 'admin';
}

export class LocalPermissionRepository implements IPermissionRepository {
  async getUserPermissions(user: UserAccount): Promise<Record<ResourcePermission, boolean>> {
    if (!user) return {} as Record<ResourcePermission, boolean>;
    const defaultPerms = (user.role && ROLE_PERMISSIONS[user.role]) || ROLE_PERMISSIONS['authenticated'];
    const permMap: Partial<Record<ResourcePermission, boolean>> = {};
    const m = user.rbacMatrix;

    const matrixResolver: Partial<Record<ResourcePermission, boolean>> = m
      ? {
          'dashboard:read': Boolean(m.dashboard?.view),
          'inventory:read': Boolean(m.inventory?.view),
          'inventory:write': Boolean(m.inventory?.create || m.inventory?.edit),
          'purchases:read': Boolean(m.purchases?.view),
          'purchases:write': Boolean(m.purchases?.create || m.purchases?.edit),
          'products:read': Boolean(m.products?.view),
          'products:write': Boolean(m.products?.create || m.products?.edit),
          'pricing:read': Boolean(m.pricing?.view),
          'pricing:write': Boolean(m.pricing?.create || m.pricing?.edit),
          'clients:read': Boolean(m.clients?.view),
          'clients:write': Boolean(m.clients?.create || m.clients?.edit),
          'quotes:read': Boolean(m.quotes?.view),
          'quotes:write': Boolean(m.quotes?.create || m.quotes?.edit),
          'orders:read': Boolean(m.orders?.view),
          'orders:write': Boolean(m.orders?.create || m.orders?.edit),
          'production:read': Boolean(m.production?.view),
          'production:write': Boolean(m.production?.create || m.production?.edit),
          'financial:read': Boolean(m.financial?.view),
          'financial:write': Boolean(m.financial?.create || m.financial?.edit),
          'users:manage': Boolean(m.team?.view || m.team?.edit),
          'settings:manage': Boolean(m.settings?.view || m.settings?.edit),
          'audit:read': Boolean(m.settings?.view),
        }
      : {};

    const allPermKeys: ResourcePermission[] = [
      'dashboard:read', 'inventory:read', 'inventory:write', 'purchases:read', 'purchases:write',
      'products:read', 'products:write', 'pricing:read', 'pricing:write', 'clients:read', 'clients:write',
      'quotes:read', 'quotes:write', 'orders:read', 'orders:write', 'production:read', 'production:write',
      'financial:read', 'financial:write', 'users:manage', 'settings:manage', 'subscription:manage', 'audit:read'
    ];

    allPermKeys.forEach((k) => {
      if (k === 'subscription:manage') {
        permMap[k] = canManageBilling(user);
      } else if (user.isOwner === true) {
        permMap[k] = true;
      } else if (user.customPermissions && user.customPermissions[k] !== undefined) {
        permMap[k] = user.customPermissions[k];
      } else if (m && matrixResolver[k] !== undefined) {
        permMap[k] = Boolean(matrixResolver[k]);
      } else {
        permMap[k] = defaultPerms.includes(k);
      }
    });

    return permMap as Record<ResourcePermission, boolean>;
  }

  async hasPermission(user: UserAccount | null, permission: ResourcePermission): Promise<boolean> {
    if (!user) return permission === 'products:read';
    if (permission === 'subscription:manage') return canManageBilling(user);
    if (user.isOwner === true) return true;

    const perms = await this.getUserPermissions(user);
    return Boolean(perms[permission]);
  }

  async hasRole(user: UserAccount | null, roles: UserRole | UserRole[]): Promise<boolean> {
    if (!user || !user.role) return false;
    const roleList = Array.isArray(roles) ? roles : [roles];
    return roleList.includes(user.role);
  }

  async canAccessModule(user: UserAccount | null, moduleId: string): Promise<boolean> {
    if (!user) return moduleId === 'products';
    if (moduleId === 'subscription') return canManageBilling(user);
    if (user.isOwner === true) return true;

    if (moduleId === 'studio-admin' || moduleId === 'studio') {
      if (user.rbacMatrix?.studio !== undefined) {
        return Boolean(user.rbacMatrix.studio.view);
      }
      return this.hasRole(user, ['admin', 'moderator']);
    }

    if (moduleId === 'reports') {
      return this.hasPermission(user, 'audit:read');
    }

    const moduleToPermMap: Record<string, ResourcePermission> = {
      dashboard: 'dashboard:read',
      inventory: 'inventory:read',
      purchases: 'purchases:read',
      products: 'products:read',
      pricing: 'pricing:read',
      clients: 'clients:read',
      quotes: 'quotes:read',
      orders: 'orders:read',
      production: 'production:read',
      financial: 'financial:read',
      users: 'users:manage',
      settings: 'settings:manage',
      subscription: 'subscription:manage',
    };

    const perm = moduleToPermMap[moduleId];
    if (!perm) return true;
    return this.hasPermission(user, perm);
  }

  async canAccessWithPlan(user: UserAccount | null, _planId: PlanId, requiredPermission: ResourcePermission): Promise<boolean> {
    return this.hasPermission(user, requiredPermission);
  }
}
