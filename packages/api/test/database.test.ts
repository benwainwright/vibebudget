import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrationsFolder } from './helpers.ts';

const pool = { end: vi.fn(async () => undefined), on: vi.fn() };
const migrate = vi.fn(async () => undefined);
vi.mock('pg', () => ({
  Pool: vi.fn(function Pool() {
    return pool;
  }),
}));
vi.mock('drizzle-orm/node-postgres/migrator', () => ({ migrate }));
const { convertConditions } = vi.hoisted(() => ({ convertConditions: vi.fn(async () => 0) }));
vi.mock('../src/db/convert-conditions.ts', () => ({ convertConditions }));

afterEach(() => vi.clearAllMocks());

describe('openDatabase', () => {
  it('connects to Postgres for postgres:// URLs and applies migrations', async () => {
    const { openDatabase } = await import('../src/db/client.ts');
    const { Pool } = await import('pg');
    const handle = await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    expect(Pool).toHaveBeenCalledWith({ connectionString: 'postgresql://user:pass@host/db', max: 5, idleTimeoutMillis: 10_000 });
    // A connection dropping while idle is logged, not thrown.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    (pool.on.mock.calls[0] as unknown as [string, (error: Error) => void])[1](new Error('Connection terminated unexpectedly'));
    expect(logged).toHaveBeenCalledWith('A database connection dropped while idle:', 'Connection terminated unexpectedly');
    logged.mockRestore();
    expect(migrate).toHaveBeenCalledWith(expect.anything(), { migrationsFolder });
    expect(convertConditions).toHaveBeenCalledOnce();
    await handle.close();
    expect(pool.end).toHaveBeenCalled();
  });

  it('says verify-full for the SSL modes the driver treats as it, so it doesn’t warn', async () => {
    const { openDatabase, withSslMode } = await import('../src/db/client.ts');
    const { Pool } = await import('pg');
    await openDatabase('postgresql://user:pass@host/db?sslmode=require&channel_binding=require', migrationsFolder);
    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({ connectionString: 'postgresql://user:pass@host/db?sslmode=verify-full&channel_binding=require' }),
    );
    for (const url of [
      'postgresql://user:pass@host/db',
      'postgresql://user:pass@host/db?sslmode=disable',
      'postgresql://user:pass@host/db?sslmode=verify-full',
      'postgresql://user:pass@host/db?uselibpqcompat=true&sslmode=require',
    ]) {
      expect(withSslMode(url)).toBe(url);
    }
    expect(withSslMode('postgres://h/db?sslmode=prefer')).toBe('postgres://h/db?sslmode=verify-full');
  });

  it('says why it couldn’t reach Postgres, and closes the pool', async () => {
    const { openDatabase, databaseProblem } = await import('../src/db/client.ts');
    const failed = (cause?: object) => Object.assign(new Error('Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"'), { cause });
    migrate.mockRejectedValueOnce(failed({ message: 'password authentication failed for user "budget"' }));
    await expect(openDatabase('postgresql://user:pass@host/db', migrationsFolder)).rejects.toThrow(
      'Couldn’t connect to and set up the database (check DATABASE_URL): password authentication failed for user "budget"',
    );
    expect(pool.end).toHaveBeenCalled();
    // A refused connection has a code but no message; with no cause, Drizzle's own message is all there is.
    expect(databaseProblem(failed({ message: '', code: 'ECONNREFUSED' })).message).toMatch(/: ECONNREFUSED$/);
    expect(databaseProblem(failed()).message).toMatch(/: Failed query: CREATE SCHEMA/);
  });

  it('tries again when the connection drops while setting up, a few times at most', async () => {
    const { openDatabase, SETUP_RETRY_MS, isPassingProblem } = await import('../src/db/client.ts');
    SETUP_RETRY_MS.splice(0, 3, 1, 1, 1);
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const reset = () =>
      Object.assign(new Error('Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"'), {
        cause: { message: 'read ECONNRESET', code: 'ECONNRESET' },
      });
    migrate.mockRejectedValueOnce(reset()).mockRejectedValueOnce(reset());
    await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    expect(migrate).toHaveBeenCalledTimes(3);
    expect(pool.end).not.toHaveBeenCalled();
    // The database's own reason, not Drizzle's query.
    expect(info).toHaveBeenCalledWith('The database wasn’t ready (read ECONNRESET); trying again in 1ms');
    migrate.mockClear();
    migrate.mockRejectedValue(reset());
    await expect(openDatabase('postgresql://user:pass@host/db', migrationsFolder)).rejects.toThrow(': read ECONNRESET');
    expect(migrate).toHaveBeenCalledTimes(4);
    expect(pool.end).toHaveBeenCalled();
    migrate.mockReset();
    info.mockRestore();
    expect(isPassingProblem(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isPassingProblem({ cause: { code: '57P01' } })).toBe(true);
    expect(isPassingProblem(new Error('password authentication failed'))).toBe(false);
    expect(isPassingProblem(undefined)).toBe(false);
  });

  it('stores embedded Postgres on disk when given a directory', async () => {
    const { openDatabase } = await import('../src/db/client.ts');
    const { Repository } = await import('../src/repository/index.ts');
    const directory = mkdtempSync(join(tmpdir(), 'budget-'));
    try {
      let handle = await openDatabase(directory, migrationsFolder);
      await new Repository(handle.db).createGroup('Saved');
      await handle.close();
      handle = await openDatabase(directory, migrationsFolder);
      expect((await new Repository(handle.db).listGroups()).map((group) => group.name)).toEqual(['Saved']);
      await handle.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('defaults to an in-memory database', async () => {
    const { openDatabase } = await import('../src/db/client.ts');
    const handle = await openDatabase(undefined, migrationsFolder);
    await handle.close();
  });
});

describe('bootstrap', () => {
  it('builds a working app from configuration', async () => {
    const { bootstrap } = await import('../src/index.ts');
    for (const [gocardless, enableBanking, monzo] of [
      [null, null, null],
      [
        { secretId: 'a', secretKey: 'b', baseUrl: undefined },
        { applicationId: 'app', privateKey: 'key', baseUrl: undefined },
        { clientId: 'id', clientSecret: 'secret', apiUrl: undefined, authUrl: undefined },
      ],
    ] as const) {
      const { app, close } = await bootstrap(
        {
          databaseUrl: 'memory://',
          appPassword: 'p',
          authSecret: 's',
          publicUrl: undefined,
          buildId: undefined,
          cronSecret: undefined,
          gocardless,
          enableBanking,
          monzo,
        },
        migrationsFolder,
      );
      expect((await app.request('/api/health')).status).toBe(200);
      const login = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'p' }),
      });
      expect(login.status).toBe(200);
      await close();
    }
  });
});

describe('schema', () => {
  it('declares foreign keys between tables', async () => {
    const { getTableConfig } = await import('drizzle-orm/pg-core');
    const schema = await import('../src/db/schema.ts');
    const references = [
      schema.bankTokens,
      schema.accounts,
      schema.categories,
      schema.assignments,
      schema.categoryTargets,
      schema.targetSnoozes,
      schema.transactions,
      schema.transactionSplits,
      schema.rules,
      schema.deletedImports,
      schema.pendingTransactions,
      schema.settledPayments,
      schema.paymentChanges,
    ].flatMap((table) => getTableConfig(table).foreignKeys.map((key) => getTableConfig(key.reference().foreignTable).name));
    expect(references).toEqual([
      'bank_links',
      'bank_links',
      'accounts',
      'category_groups',
      'categories',
      'categories',
      'categories',
      'accounts',
      'recurring_transactions',
      'accounts',
      'transactions',
      'transactions',
      'accounts',
      'transactions',
      'accounts',
      'accounts',
      'accounts',
      'accounts',
      'recurring_transactions',
      'recurring_transactions',
      'transactions',
      'recurring_transactions',
    ]);
  });
});
