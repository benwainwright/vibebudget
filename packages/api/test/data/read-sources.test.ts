import { getValue } from '@budget/core';
import type { PGlite } from '@electric-sql/pglite';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { listSourcesOf, READ_SOURCES, type Read } from '#src/data/read-sources.ts';
import * as schema from '#src/db/schema.ts';
import { databaseOf } from '#test/support/repository.ts';
import { seed, testApp } from '#test/support/splits-fixtures.ts';

const [TODAY, MONTH] = ['2026-12-14', '2026-12'];
const DAYS = [`${MONTH}-01`, TODAY] as const;
const TABLES = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .map((table) => getTableName(table));

async function seedEverything() {
  const { rent, power, account } = await seed();
  const { call } = testApp;
  const typed = { accountId: account.id, date: TODAY, amount: -300, payee: 'Shop' };
  const shop = await call.body('POST', '/transactions', { ...typed, amount: -1000 });
  await call.body('PUT', `/transactions/${shop.id}/splits`, {
    splits: [
      { categoryId: rent.id, amount: -400 },
      { categoryId: power.id, amount: -600 },
    ],
  });
  const waiting = await call.body('POST', '/transactions', typed);
  await databaseOf(testApp.repository).execute(sql`update transactions set awaiting_bank = true where id = ${waiting.id}`);
  const monthly = { name: 'Rent', frequency: 'monthly', anchorDate: '2026-12-01', amount: -500, query: 'payee = rent' };
  const schedule = await call.body('POST', '/recurring', monthly);
  const scenario = await call.body('POST', '/scenarios', {
    name: 'Raise',
    overlay: { targets: [], snoozes: [], payments: [], stopped: [] },
  });
  return { categoryId: rent.id, waitingId: waiting.id, recurringId: schedule.id, scenarioId: scenario.id };
}

type Seeded = Awaited<ReturnType<typeof seedEverything>>;

const pageOf = { filter: {}, limit: 10, transactionOrder: {} };

const READING: Record<Read, (seeded: Seeded) => Promise<unknown>> = {
  'accessTokens.listAccessTokens': () => testApp.repository.accessTokens.listAccessTokens(),
  'accounts.listAccounts': () => testApp.repository.accounts.listAccounts(),
  'accounts.listBudgetChangesSince': () => testApp.repository.accounts.listBudgetChangesSince(TODAY),
  'budget.readBudgetInput': () => testApp.repository.budget.readBudgetInput(TODAY),
  'budget.listCategoryActivity': ({ categoryId }) =>
    testApp.repository.budget.listCategoryActivity({ month: MONTH, categoryId, today: TODAY }),
  'budget.listEverydaySpending': () => testApp.repository.budget.listEverydaySpending(...DAYS),
  'categories.listGroups': () => testApp.repository.categories.listGroups(),
  'categories.listCategories': () => testApp.repository.categories.listCategories(),
  'history.listBudgetedSince': () => testApp.repository.history.listBudgetedSince(MONTH),
  'payees.listPayees': () => testApp.repository.payees.listPayees(),
  'payees.listSimilarPayees': () => testApp.repository.payees.listSimilarPayees(),
  'payees.readPayeeTagMap': () => testApp.repository.payees.readPayeeTagMap(),
  'reports.readSpendingReport': () => testApp.repository.reports.readSpendingReport(...DAYS),
  'reports.reportActivity': ({ categoryId }) =>
    testApp.repository.reports.reportActivity({ kind: 'spending', categories: [categoryId], from: DAYS[0], to: DAYS[1] }),
  'reports.readPayeeReport': () => testApp.repository.reports.readPayeeReport(...DAYS),
  'reports.readBalanceReport': () => testApp.repository.reports.readBalanceReport(...DAYS),
  'reviews.readReview': () => testApp.repository.reviews.readReview(TODAY),
  'reviews.previewReview': () =>
    testApp.repository.reviews.previewReview({ month: '2026-11', changes: [], canTakeFromLater: false }, TODAY),
  'rules.listRules': () => testApp.repository.rules.listRules(),
  'scenarios.listScenarios': () => testApp.repository.scenarios.listScenarios(),
  'scenarios.getScenario': ({ scenarioId }) => testApp.repository.scenarios.getScenario(scenarioId),
  'schedulePayments.listOverdueOptions': ({ recurringId }) =>
    testApp.repository.schedulePayments.listOverdueOptions({ recurringId, due: '2026-12-01', today: TODAY }),
  'schedules.listRecurring': () => testApp.repository.schedules.listRecurring(),
  'schedules.listRecurringMatches': () => testApp.repository.schedules.listRecurringMatches(),
  'settings.getDashboardLayout': () => testApp.repository.settings.getDashboardLayout(),
  'settings.getNotificationSettings': () => testApp.repository.settings.getNotificationSettings(),
  'transactions.listTags': () => testApp.repository.transactions.listTags(),
  'transactions.listSearchable': () => testApp.repository.transactions.listSearchable({}),
  'transactions.listTransactionPage': () => testApp.repository.transactions.listTransactionPage(pageOf),
  'transactions.toCategorise': () => testApp.repository.transactions.toCategorise(MONTH),
  'transactions.listRecentTransactions': () => testApp.repository.transactions.listRecentTransactions(10, TODAY),
  'typedIn.listAwaitingBank': () => testApp.repository.typedIn.listAwaitingBank(),
  'typedIn.pairOptions': ({ waitingId }) => testApp.repository.typedIn.pairOptions(waitingId),
};

const READS = Object.keys(READING) as Read[];

const recordTables = async (read: () => Promise<unknown>): Promise<string[]> => {
  const { $client } = databaseOf(testApp.repository) as unknown as { $client: PGlite };
  const query = vi.spyOn($client, 'query');
  await read();
  const asked = query.mock.calls.map(([text]) => text).join('\n');
  return TABLES.filter((table) => asked.includes(`"${table}"`));
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what a read is said to depend on', () => {
  it('is checked for every read', () => {
    const declared = Object.entries(READ_SOURCES).flatMap(([store, methods]) => Object.keys(methods).map((method) => `${store}.${method}`));
    expect([...READS].toSorted((first, second) => first.localeCompare(second))).toEqual(
      declared.toSorted((first, second) => first.localeCompare(second)) as Read[],
    );
  });

  it.each(READS)('has every table %s asks', async (read) => {
    const seeded = await seedEverything();
    const tables = await recordTables(() => getValue(READING, read)(seeded));
    expect(tables).not.toEqual([]);
    const sources = new Set<string>(listSourcesOf([read]));
    expect(tables.filter((table) => !sources.has(table))).toEqual([]);
  });
});
