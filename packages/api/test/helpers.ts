import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.ts';
import { BankService } from '../src/bank-service.ts';
import { sql } from 'drizzle-orm';
import { openDatabase, type DatabaseHandle } from '../src/db/client.ts';
import { GoCardlessClient } from '../src/gocardless/client.ts';
import { createMockBank } from '../src/gocardless/mock-bank.ts';
import { Repository } from '../src/repository.ts';

export const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
export const NOW = new Date('2026-12-14T12:00:00Z');

let shared: Promise<DatabaseHandle> | undefined;

/**
 * Starting embedded Postgres takes about a second, so each test file shares
 * one database and every test starts by emptying it.
 */
export async function createRepository() {
  shared ??= openDatabase('memory://', migrationsFolder);
  const database = await shared;
  await database.db.execute(
    sql`truncate table transactions, assignments, categories, category_groups, accounts, bank_links cascade`,
  );
  return { repository: new Repository(database.db), close: async () => undefined };
}

/** A GoCardless client wired to the in-process mock bank. */
export function mockGoCardless(today: () => Date = () => NOW) {
  const bank = createMockBank({ publicUrl: 'http://mock-bank.test', today });
  const client = new GoCardlessClient({
    secretId: 'id',
    secretKey: 'key',
    baseUrl: 'http://mock-bank.test/',
    fetch: (input, init) => Promise.resolve(bank.request(String(input), init)),
  });
  return { bank, client };
}

export async function createTestApp(options: { gocardless?: boolean; cronSecret?: string } = {}) {
  const { repository, close } = await createRepository();
  const mock = mockGoCardless();
  let now = NOW;
  const bank = new BankService(repository, options.gocardless === false ? null : mock.client, () => now);
  const app = createApp({
    repository,
    bank,
    appPassword: 'secret',
    authSecret: 'auth-secret',
    cronSecret: options.cronSecret,
    now: () => now,
  });
  const login = await app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret' }),
  });
  const { token } = (await login.json()) as { token: string };

  const call = async (method: string, path: string, body?: unknown) => {
    const response = await app.request(`/api${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as any };
  };

  return {
    app,
    repository,
    mockBank: mock.bank,
    call,
    setNow: (value: Date) => {
      now = value;
    },
    close,
  };
}
