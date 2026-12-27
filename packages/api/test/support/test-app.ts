import { definedOnly } from '@budget/core';
import { createApp } from '#src/app.ts';
import { BankService } from '#src/bank-service/bank-service.ts';
import { BankWatch } from '#src/bank-watch/bank-watch.ts';
import { quietMinute } from '#src/bank-watch/quiet-minute.ts';
import { memoryStore } from '#src/bank-watch/store.ts';
import type { DatabaseHandle } from '#src/db/client.ts';
import type { MonzoClient } from '#src/monzo/client.ts';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { People } from '#src/people.ts';
import { Repository } from '#src/repository/repository.ts';
import type { AppDependencies, Budget } from '#src/routes/context.ts';
import { EncryptedTokenStore } from '#src/token-store.ts';
import type { PushSender } from '#src/warnings/types.ts';
import { apiCaller } from './call-api.ts';
import { mockMonzo } from './mock-monzo.ts';
import { NOW } from './now.ts';
import { createRepository } from './repository.ts';

const AUTH_SECRET = 'auth-secret';

interface TestAppOptions {
  monzo?: boolean;
  cronSecret?: string;
  publicUrl?: string;
  buildId?: string;
}

interface Push {
  endpoint: string;
  payload: Record<string, string>;
  origin: string;
}

interface BanksParts {
  client: MonzoClient;
  hasMonzo: boolean;
  now: () => Date;
}

interface BudgetsParts {
  repository: Repository;
  bank: BankService;
  database: DatabaseHandle;
  people: People;
  bankFor: (store: Repository, hasClient: boolean) => BankService;
}

function banksWith({ client, hasMonzo, now }: BanksParts) {
  return (store: Repository, hasClient = true): BankService => {
    const tokens = new EncryptedTokenStore(store.bankLinks, AUTH_SECRET);
    const provider = new MonzoProvider({ client, tokens, now: () => now().getTime() });
    return new BankService({
      repository: store,
      monzo: hasMonzo && hasClient ? provider : null,
      now,
    });
  };
}

function budgetsOf({
  repository,
  bank,
  database,
  people,
  bankFor,
}: BudgetsParts): AppDependencies['openBudget'] {
  return async (person): Promise<Budget> => {
    const schema = people.budgetOf(person);
    if (schema === null) {
      return { repository, bank };
    }
    const theirs = new Repository(await database.openBudget(schema));
    return { repository: theirs, bank: bankFor(theirs, people.monzoClientOf(person) !== null) };
  };
}

function recordPushes() {
  const pushes: Push[] = [];
  const pushFailures: Error[] = [];
  const sendPush: PushSender = ({ subscription, payload, origin }) => {
    const failure = pushFailures.shift();
    if (failure) {
      return Promise.reject(failure);
    }
    pushes.push({
      endpoint: subscription.endpoint,
      payload: JSON.parse(payload) as Record<string, string>,
      origin,
    });
    return Promise.resolve();
  };
  return { pushes, pushFailures, sendPush };
}

async function openTestBudgets(clock: { now: Date }, hasMonzo: boolean) {
  const { repository, database } = await createRepository();
  const now = () => clock.now;
  const monzo = mockMonzo(
    () => NOW,
    () => clock.now.getTime(),
  );
  const bankFor = banksWith({ client: monzo.client, hasMonzo, now });
  const people = new People({ db: database.db, appPassword: 'secret', authSecret: AUTH_SECRET });
  await people.ensureOwner('admin');
  const watch = hasMonzo
    ? new BankWatch({
        store: memoryStore(),
        secret: AUTH_SECRET,
        client: monzo.client,
        now: () => clock.now.getTime(),
      })
    : null;
  return {
    repository,
    database,
    people,
    watch,
    monzoMock: monzo.bank,
    bank: bankFor(repository),
    bankFor,
  };
}

export async function createTestApp({
  monzo = true,
  cronSecret,
  publicUrl,
  buildId,
}: TestAppOptions = {}) {
  const clock = { now: NOW };
  const { bankFor, ...opened } = await openTestBudgets(clock, monzo);
  const { people, watch } = opened;
  const { sendPush, ...pushed } = recordPushes();
  const openBudget = budgetsOf({ ...opened, bankFor });
  const now = () => clock.now;
  const app = createApp({
    sendPush,
    people,
    openBudget,
    watch,
    authSecret: AUTH_SECRET,
    cronSecret,
    now,
    ...definedOnly({ publicUrl, buildId }),
  });
  const send = apiCaller(app, '');
  const callAs = (token: string) => apiCaller(app, token);
  const signIn = async (password: string, name?: string) => {
    const { token } = await send.body('POST', '/auth/login', { name, password });
    return Object.assign(callAs(token), { token });
  };
  const cron = async (path: string, secret = cronSecret) => {
    const request = new Request(`http://localhost/api/cron/${path}`, {
      headers: { authorization: `Bearer ${String(secret)}` },
    });
    const quiet = await quietMinute({ request, cronSecret, watch });
    return { quiet: quiet !== null, response: quiet ?? (await app.request(request)) };
  };
  const setNow = (value: Date) => {
    clock.now = value;
  };
  return {
    ...opened,
    ...pushed,
    app,
    send,
    callAs,
    signIn,
    cron,
    setNow,
    call: await signIn('secret'),
  };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
