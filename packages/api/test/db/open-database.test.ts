import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureLog } from '#test/support/captured-log.ts';
import { migrationsFolder } from '#test/support/migrations-folder.ts';

const client = {
  query: vi.fn((_query: unknown) => Promise.resolve({ rows: [{ last: null }] as unknown[] })),
  release: vi.fn(),
};
const pool = {
  connect: () => Promise.resolve(client),
  end: vi.fn(() => Promise.resolve()),
  on: vi.fn(),
};
const migrate = vi.fn(() => Promise.resolve());
vi.mock('pg', () => ({
  Pool: vi.fn(function Pool() {
    return pool;
  }),
}));
vi.mock('drizzle-orm/node-postgres/migrator', () => ({ migrate }));
const { convertConditions } = vi.hoisted(() => ({
  convertConditions: vi.fn(() => Promise.resolve(0)),
}));
vi.mock('#src/db/convert-conditions.ts', () => ({ convertConditions }));

afterEach(() => {
  vi.clearAllMocks();
  migrate.mockReset();
});

const failed = (cause?: object) =>
  new Error('Failed query: CREATE SCHEMA IF NOT EXISTS "drizzle"', { cause });

const reset = () => failed({ message: 'read ECONNRESET', code: 'ECONNRESET' });

const quickRetries = async () => {
  const { openDatabase } = await import('#src/db/open-database.ts');
  const { SETUP_RETRY_MS } = await import('#src/db/open-postgres.ts');
  SETUP_RETRY_MS.splice(0, 3, 1, 1, 1);
  const info = captureLog();
  return { openDatabase, info };
};

describe('openDatabase', () => {
  it('connects to Postgres for postgres:// URLs and applies migrations', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const { Pool } = await import('pg');
    const handle = await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    expect(Pool).toHaveBeenCalledWith({
      connectionString: 'postgresql://user:pass@host/db',
      max: 5,
      idleTimeoutMillis: 10_000,
    });
    const logged = captureLog('error');
    (pool.on.mock.calls[0] as unknown as [string, (error: Error) => void])[1](
      new Error('Connection terminated unexpectedly'),
    );
    expect(logged).toEqual([
      '[database] A database connection dropped while idle {"error":"Connection terminated unexpectedly"}',
    ]);
    expect(migrate).toHaveBeenCalledWith(expect.anything(), { migrationsFolder });
    expect(convertConditions).toHaveBeenCalledOnce();
    await handle.close();
    expect(pool.end).toHaveBeenCalled();
  });

  it('says verify-full for the SSL modes the driver treats as it, so it doesn’t warn', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const { withSslMode } = await import('#src/db/open-postgres.ts');
    const { Pool } = await import('pg');
    await openDatabase(
      'postgresql://user:pass@host/db?sslmode=require&channel_binding=require',
      migrationsFolder,
    );
    expect(Pool).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionString:
          'postgresql://user:pass@host/db?sslmode=verify-full&channel_binding=require',
      }),
    );
    for (const url of [
      'postgresql://user:pass@host/db',
      'postgresql://user:pass@host/db?sslmode=disable',
      'postgresql://user:pass@host/db?sslmode=verify-full',
      'postgresql://user:pass@host/db?uselibpqcompat=true&sslmode=require',
    ]) {
      expect(withSslMode(url)).toBe(url);
    }
    expect(withSslMode('postgres://h/db?sslmode=prefer')).toBe(
      'postgres://h/db?sslmode=verify-full',
    );
  });

  it('says why it couldn’t reach Postgres, and closes the pool', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const { databaseProblem } = await import('#src/db/problems.ts');
    migrate.mockRejectedValueOnce(
      failed({ message: 'password authentication failed for user "budget"' }),
    );
    await expect(openDatabase('postgresql://user:pass@host/db', migrationsFolder)).rejects.toThrow(
      'Couldn’t connect to and set up the database (check DATABASE_URL): password authentication failed for user "budget"',
    );
    expect(pool.end).toHaveBeenCalled();
    expect(databaseProblem(failed({ message: '', code: 'ECONNREFUSED' })).message).toMatch(
      /: ECONNREFUSED$/,
    );
    expect(databaseProblem(failed()).message).toMatch(/: Failed query: CREATE SCHEMA/);
  });

  it('tries again when the connection drops while setting up, a few times at most', async () => {
    const { openDatabase, info } = await quickRetries();
    migrate.mockRejectedValueOnce(reset()).mockRejectedValueOnce(reset());
    await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    expect(migrate).toHaveBeenCalledTimes(4);
    expect(pool.end).not.toHaveBeenCalled();
    expect(info).toContain(
      '[database] The database wasn’t ready, so trying again {"reason":"read ECONNRESET","waitMs":1}',
    );
  });

  it('gives up when the database stays out of reach', async () => {
    const { openDatabase } = await quickRetries();
    migrate.mockRejectedValue(reset());
    await expect(openDatabase('postgresql://user:pass@host/db', migrationsFolder)).rejects.toThrow(
      ': read ECONNRESET',
    );
    expect(migrate).toHaveBeenCalledTimes(4);
    expect(pool.end).toHaveBeenCalled();
  });

  it('tries again without waiting when two servers set it up at once', async () => {
    const { openDatabase } = await quickRetries();
    migrate.mockRejectedValueOnce(failed({ message: 'duplicate key value', code: '23505' }));
    await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    expect(migrate).toHaveBeenCalledTimes(3);
  });

  it('knows a passing problem from a lasting one', async () => {
    const { isPassingProblem } = await import('#src/db/problems.ts');
    expect(isPassingProblem(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isPassingProblem({ cause: { code: '57P01' } })).toBe(true);
    expect(isPassingProblem(new Error('password authentication failed'))).toBe(false);
    expect(isPassingProblem(undefined)).toBe(false);
  });

  it('opens other people’s budgets, each in a schema of its own', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const opened = await openDatabase('postgresql://user:pass@host/db', migrationsFolder);
    const name = `budget_${'a'.repeat(32)}`;
    const asked = () =>
      client.query.mock.calls.map(([query]) =>
        typeof query === 'string' ? query : (query as { text: string }).text,
      );
    await opened.openBudget(name);
    expect(asked()[0]).toBe(`begin; set local search_path to "${name}"`);
    expect(asked()).toContain(`create schema if not exists "${name}"`);
    expect(asked().filter((text) => text.includes('REFERENCES')).length).toBeGreaterThan(10);
    expect(asked().filter((text) => text.includes('"public"'))).toEqual([]);
    client.query.mockClear();
    client.query.mockResolvedValue({ rows: [{ last: '9999999999999' }] });
    await opened.openBudget(name);
    expect(asked().some((text) => text.includes('CREATE'))).toBe(false);
  });

  it('stores embedded Postgres on disk when given a directory', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const { Repository } = await import('#src/repository/repository.ts');
    const directory = mkdtempSync(path.join(tmpdir(), 'budget-'));
    try {
      let handle = await openDatabase(directory, migrationsFolder);
      await new Repository(handle.db).categories.createGroup('Saved');
      await handle.close();
      handle = await openDatabase(directory, migrationsFolder);
      const groups = await new Repository(handle.db).categories.listGroups();
      expect(groups.map((group) => group.name)).toEqual(['Saved']);
      await handle.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('defaults to an in-memory database', async () => {
    const { openDatabase } = await import('#src/db/open-database.ts');
    const handle = await openDatabase(undefined, migrationsFolder);
    expect(await handle.db.execute('select 1 as one')).toHaveProperty('rows', [{ one: 1 }]);
    await handle.close();
  });
});

describe('bootstrap', () => {
  it('builds a working app from configuration', async () => {
    const { bootstrap } = await import('#src/index.ts');
    for (const monzo of [
      null,
      { clientId: 'id', clientSecret: 'secret', apiUrl: undefined, authUrl: undefined },
    ]) {
      const { app, close } = await bootstrap({
        config: {
          databaseUrl: 'memory://',
          appPassword: 'p',
          adminName: 'admin',
          authSecret: 's',
          publicUrl: undefined,
          buildId: undefined,
          cronSecret: undefined,
          monzo,
        },
        migrationsFolder,
      });
      expect(await app.request('/api/health')).toHaveProperty('status', 200);
      const login = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: 'p' }),
      });
      expect(login.status).toBe(200);
      const call = async ({
        token,
        method,
        path,
        body,
      }: {
        token: string;
        method: string;
        path: string;
        body?: object;
      }) => {
        const response = await app.request(`/api${path}`, {
          method,
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          ...(body && { body: JSON.stringify(body) }),
        });
        return (await response.json()) as Record<string, unknown>;
      };
      const mine = ((await login.json()) as { token: string }).token;
      expect(await call({ token: mine, method: 'GET', path: '/bank/status' })).toEqual({
        enabled: monzo !== null,
      });
      const them = { name: 'Sam', password: 'correct horse' };
      await call({ token: mine, method: 'POST', path: '/users', body: them });
      const signedIn = await call({ token: '', method: 'POST', path: '/auth/login', body: them });
      const theirs = signedIn['token'] as string;
      expect(await call({ token: theirs, method: 'GET', path: '/bank/status' })).toEqual({
        enabled: false,
      });
      await call({
        token: theirs,
        method: 'PUT',
        path: '/me/monzo-client',
        body: { clientId: 'theirs', clientSecret: 'secret' },
      });
      expect(await call({ token: theirs, method: 'GET', path: '/bank/status' })).toEqual({
        enabled: true,
      });
      await close();
    }
  });
});

describe('schema', () => {
  it('declares foreign keys between tables', async () => {
    const { getTableConfig } = await import('drizzle-orm/pg-core');
    const schema = await import('#src/db/schema.ts');
    const { users } = await import('#src/db/shared-schema.ts');
    expect(getTableConfig(users).indexes.map((index) => index.config.name)).toEqual([
      'users_name_idx',
    ]);
    const references = [
      schema.bankTokens,
      schema.accounts,
      schema.categories,
      schema.assignments,
      schema.categoryTargets,
      schema.targetSnoozes,
      schema.givenUp,
      schema.transactions,
      schema.transactionSplits,
      schema.rules,
      schema.deletedImports,
      schema.pendingTransactions,
      schema.settledPayments,
      schema.paymentChanges,
    ].flatMap((table) =>
      getTableConfig(table).foreignKeys.map(
        (key) => getTableConfig(key.reference().foreignTable).name,
      ),
    );
    expect(references).toEqual([
      'bank_links',
      'bank_links',
      'accounts',
      'category_groups',
      'categories',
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
