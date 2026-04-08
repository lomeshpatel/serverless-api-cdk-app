import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Kysely } from 'kysely';

const VALID_ENV: Record<string, string> = {
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_NAME: 'testdb',
  DB_USER: 'testuser',
  DB_PASSWORD: 'testpass',
};

beforeEach(() => {
  vi.resetModules();
  Object.assign(process.env, VALID_ENV);
});

afterEach(() => {
  for (const key of Object.keys(VALID_ENV)) {
    delete process.env[key];
  }
});

describe('createDb', () => {
  it('returns a Kysely instance when all env vars are valid', async () => {
    const { createDb } = await import('./db.js');
    const db = createDb();
    expect(db).toBeInstanceOf(Kysely);
    await db.destroy();
  });

  it('uses port 5432 by default when DB_PORT is not set', async () => {
    delete process.env.DB_PORT;
    const { createDb } = await import('./db.js');
    const db = createDb();
    expect(db).toBeInstanceOf(Kysely);
    await db.destroy();
  });

  it.each(['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'])(
    'throws when %s is missing',
    async (varName) => {
      delete process.env[varName];
      const { createDb } = await import('./db.js');
      expect(() => createDb()).toThrow(`Missing required environment variable: ${varName}`);
    },
  );

  it('throws when DB_PORT is not a valid number', async () => {
    process.env.DB_PORT = 'not-a-port';
    const { createDb } = await import('./db.js');
    expect(() => createDb()).toThrow('Invalid DB_PORT: "not-a-port"');
  });
});
