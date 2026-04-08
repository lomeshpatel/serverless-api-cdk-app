import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { Database } from './schema.js';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function createDb(): Kysely<Database> {
  const port = parseInt(process.env.DB_PORT ?? '5432', 10);
  if (isNaN(port)) throw new Error(`Invalid DB_PORT: "${process.env.DB_PORT}"`);

  return new Kysely<Database>({
    dialect: new PostgresDialect({
      pool: new Pool({
        host: requireEnv('DB_HOST'),
        port,
        database: requireEnv('DB_NAME'),
        user: requireEnv('DB_USER'),
        password: requireEnv('DB_PASSWORD'),
        max: 1,
        connectionTimeoutMillis: 5000,
      }),
    }),
  });
}
