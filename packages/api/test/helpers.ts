import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.ts';
import { BankService } from '../src/bank-service.ts';
import { BankWatch, memoryStore, quietMinute } from '../src/bank-watch.ts';
import { sql } from 'drizzle-orm';
import { openDatabase, type DatabaseHandle } from '../src/db/client.ts';
import { generateKeyPairSync } from 'node:crypto';
import type { BankProvider } from '../src/bank-provider.ts';
import { EnableBankingClient } from '../src/enablebanking/client.ts';
import { createEnableBankingMock } from '../src/enablebanking/mock-bank.ts';
import { EnableBankingProvider } from '../src/enablebanking/provider.ts';
import { GoCardlessClient } from '../src/gocardless/client.ts';
import { createMockBank } from '../src/gocardless/mock-bank.ts';
import { GoCardlessProvider } from '../src/gocardless/provider.ts';
import { MonzoClient } from '../src/monzo/client.ts';
import { createMonzoMock } from '../src/monzo/mock-bank.ts';
import { MonzoProvider } from '../src/monzo/provider.ts';
import { People } from '../src/people.ts';
import { Repository } from '../src/repository/index.ts';
import { EncryptedTokenStore } from '../src/token-store.ts';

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
    sql`truncate table transactions, assignments, categories, category_targets, category_groups, accounts, bank_links, rules, recurring_transactions, transaction_splits, settings, pot_transfers, access_tokens, auto_budget_runs, budget_moves, scenarios cascade`,
  );
  await database.db.execute(sql`truncate table shared.users`);
  return { repository: new Repository(database.db), database, close: async () => undefined };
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

export const { privateKey: TEST_PRIVATE_KEY } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});

/** An Enable Banking client wired to the in-process mock. */
export function mockEnableBanking(today: () => Date = () => NOW) {
  const bank = createEnableBankingMock({ publicUrl: 'http://eb.test', today });
  const client = new EnableBankingClient({
    applicationId: 'app-id',
    privateKey: TEST_PRIVATE_KEY,
    baseUrl: 'http://eb.test/',
    fetch: (input, init) => Promise.resolve(bank.request(String(input).replace('http://eb.test', ''), init)),
  });
  return { bank, client };
}

/** A Monzo client wired to the in-process mock. */
export function mockMonzo(today: () => Date = () => NOW, now: () => number = () => today().getTime()) {
  const bank = createMonzoMock({ today });
  const client = new MonzoClient({
    now,
    clientId: 'client-id',
    clientSecret: 'client-secret',
    apiUrl: 'http://monzo.test/',
    authUrl: 'http://monzo.test/auth',
    fetch: (input, init) => Promise.resolve(bank.request(String(input).replace('http://monzo.test', ''), init)),
  });
  return { bank, client };
}

export async function createTestApp(
  options: { providers?: ('monzo' | 'enablebanking' | 'gocardless')[]; cronSecret?: string; publicUrl?: string; buildId?: string } = {},
) {
  const { repository, database, close } = await createRepository();
  const mock = mockGoCardless();
  const eb = mockEnableBanking();
  const monzo = mockMonzo(
    () => NOW,
    () => now.getTime(),
  );
  let now = NOW;
  const offered = options.providers ?? ['enablebanking', 'gocardless'];
  const bankFor = (store: Repository, withMonzo = true) => {
    const available: Record<string, BankProvider> = {
      monzo: new MonzoProvider(monzo.client, new EncryptedTokenStore(store, 'auth-secret'), () => now.getTime()),
      enablebanking: new EnableBankingProvider(eb.client),
      gocardless: new GoCardlessProvider(mock.client),
    };
    const providers = offered.filter((id) => withMonzo || id !== 'monzo').map((id) => available[id] as BankProvider);
    return new BankService(store, providers, () => now);
  };
  const bank = bankFor(repository);
  const people = new People(database.db, 'secret', 'auth-secret');
  await people.ensureOwner('admin');
  /** Push notifications sent, and what the next send does instead of succeeding. */
  const pushes: { endpoint: string; payload: Record<string, string>; origin: string }[] = [];
  const pushFailures: unknown[] = [];
  const watch = offered.includes('monzo') ? new BankWatch(memoryStore(), 'auth-secret', monzo.client, () => now.getTime()) : null;
  const app = createApp({
    sendPush: async (subscription, payload, origin) => {
      if (pushFailures.length > 0) throw pushFailures.shift();
      pushes.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload) as Record<string, string>, origin });
    },
    people,
    openBudget: async (person) => {
      const schema = people.budgetOf(person);
      if (schema === null) return { repository, bank };
      const theirs = new Repository(await database.openBudget(schema));
      return { repository: theirs, bank: bankFor(theirs, people.monzoClientOf(person) !== null) };
    },
    watch,
    authSecret: 'auth-secret',
    cronSecret: options.cronSecret,
    ...(options.publicUrl ? { publicUrl: options.publicUrl } : {}),
    ...(options.buildId ? { buildId: options.buildId } : {}),
    now: () => now,
  });
  const send = async (method: string, path: string, body?: unknown, token = '') => {
    const response = await app.request(`/api${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as any };
  };
  /** Signs in, and gives what calls the API as that person. Without a name, it's the first person. */
  const signIn = async (password: string, name?: string) => {
    const { token } = (await send('POST', '/auth/login', { name, password })).body as { token: string };
    return Object.assign((method: string, path: string, body?: unknown) => send(method, path, body, token), { token });
  };
  const call = await signIn('secret');

  /** Answers a cron request as Vercel's function does: only starting the app when there's something to sync. */
  const cron = async (path: string, secret = options.cronSecret) => {
    const request = new Request(`http://localhost/api/cron/${path}`, { headers: { authorization: `Bearer ${secret}` } });
    const quiet = await quietMinute(request, options.cronSecret, watch);
    return { quiet: quiet !== null, response: quiet ?? (await app.request(request)) };
  };

  return {
    app,
    cron,
    repository,
    bank,
    mockBank: mock.bank,
    enableBankingMock: eb.bank,
    monzoMock: monzo.bank,
    pushes,
    pushFailures,
    call,
    send,
    signIn,
    people,
    database,
    watch,
    setNow: (value: Date) => {
      now = value;
    },
    close,
  };
}

/** What the daily sync did for the first person. */
export async function ownersReport<T = Record<string, unknown>>(response: Response): Promise<T> {
  const [{ person, ...report }] = ((await response.json()) as { people: [{ person: string } & T] }).people;
  if (person !== 'owner') throw new Error(`${person} came before the first person`);
  return report as unknown as T;
}
