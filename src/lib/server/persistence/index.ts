import { isSupabaseAdminConfigured } from '../../supabase/admin';
import { FilePersistenceDriver, type ErpPersistenceDriver } from './file-driver';
import { SupabasePersistenceDriver } from './supabase-driver';
import { createDefaultDatabase, type ErpDatabaseSchema } from './schema';

export type PersistenceKind = 'supabase' | 'file';

export function resolvePersistenceKind(): PersistenceKind {
  const override = (process.env.ERP_STORAGE_DRIVER || '').trim().toLowerCase();
  if (override === 'file') return 'file';
  if (override === 'supabase') return 'supabase';
  return isSupabaseAdminConfigured() ? 'supabase' : 'file';
}

let cachedDriver: ErpPersistenceDriver | null = null;
let cachedKind: PersistenceKind | null = null;

/**
 * Single driver instance per process: the Supabase driver keeps a per-database
 * write snapshot in memory, so `getDb()` and `saveDb()` must share the instance.
 */
export function getPersistenceDriver(): ErpPersistenceDriver {
  const kind = resolvePersistenceKind();
  if (!cachedDriver || cachedKind !== kind) {
    cachedDriver = kind === 'supabase' ? new SupabasePersistenceDriver() : new FilePersistenceDriver();
    cachedKind = kind;
  }
  return cachedDriver;
}

export function createDriver(kind: PersistenceKind): ErpPersistenceDriver {
  return kind === 'supabase' ? new SupabasePersistenceDriver() : new FilePersistenceDriver();
}

export async function loadDatabase(): Promise<ErpDatabaseSchema> {
  const driver = getPersistenceDriver();
  const loaded = await driver.load();
  if (loaded) return loaded;
  const seeded = createDefaultDatabase();
  await driver.save(seeded);
  return seeded;
}

/**
 * Persists the exact object returned by `loadDatabase()`: the Supabase driver diffs
 * against the snapshot attached to that object, so it must not be re-shaped/copied here.
 */
export async function persistDatabase(db: ErpDatabaseSchema): Promise<void> {
  await getPersistenceDriver().save(db);
}
