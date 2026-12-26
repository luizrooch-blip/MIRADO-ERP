import fs from 'fs';
import path from 'path';
import type { ErpDatabaseSchema } from './schema';
import { ensureDbShape } from './schema';

export interface ErpPersistenceDriver {
  readonly kind: 'file' | 'supabase';
  /** Returns null when no persisted database exists yet (caller seeds defaults). */
  load(): Promise<ErpDatabaseSchema | null>;
  save(db: ErpDatabaseSchema): Promise<void>;
}

export function resolveDataFilePath(): string {
  return process.env.ERP_DATA_FILE || path.join(process.cwd(), 'data', 'database.json');
}

/**
 * Local JSON file driver — development/test fallback only.
 * The Vercel filesystem is read-only at runtime, so production uses Supabase.
 */
export class FilePersistenceDriver implements ErpPersistenceDriver {
  readonly kind = 'file' as const;

  async load(): Promise<ErpDatabaseSchema | null> {
    const file = resolveDataFilePath();
    if (!fs.existsSync(file)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      return ensureDbShape(parsed);
    } catch {
      return null;
    }
  }

  async save(db: ErpDatabaseSchema): Promise<void> {
    const file = resolveDataFilePath();
    const dir = path.dirname(file);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(file, JSON.stringify(db, null, 2), 'utf8');
  }
}
