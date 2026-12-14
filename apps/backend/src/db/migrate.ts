import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as path from 'path';

import { handlePgNotice } from './notice-handler';

/**
 * One-shot migration runner.
 * Keeps zero dependency on `lib/env` so CI/CD migration workflows only need
 * `DATABASE_URL` (no JWT_SECRET / REFRESH_TOKEN_SECRET required).
 * Run with: bun run src/db/migrate.ts
 */
const connectionString =
  process.env['DATABASE_URL'] || 'postgresql://boardly:boardly_dev@localhost:5432/boardly_dev';

const sql = postgres(connectionString, { max: 1, onnotice: handlePgNotice });
const db = drizzle(sql);

const migrationsFolder = path.join(import.meta.dir, 'migrations');
console.log('🔄  Running migrations from:', migrationsFolder);

try {
  await migrate(db, { migrationsFolder });
  console.log('✅  Migrations applied successfully');
} catch (err) {
  console.error('❌  Migration failed:', err);
  process.exit(1);
} finally {
  await sql.end();
}
