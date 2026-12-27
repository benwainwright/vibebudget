import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import type { Database } from '#src/db/client.ts';
import { convertConditions } from '#src/db/convert-conditions.ts';
import { perTest } from '#test/support/per-test.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const oldConditions = async ({ database, account }: { database: Database; account: string }) => {
  await database.execute(
    sql`insert into rules (id, name, sort_order, enabled, conditions, payee) values ('r1', 'Coffee', 0, true, ${JSON.stringify(
      [
        { type: 'text', field: 'payee', operator: 'fuzzy', value: 'Bee Barbers' },
        { type: 'account', accountId: account, not: true },
      ],
    )}::jsonb, 'Barber')`,
  );
  await database.execute(
    sql`insert into recurring_transactions (id, name, frequency, sort_order, conditions) values ('s1', 'Rent', 'monthly', 0, ${JSON.stringify(
      [
        { type: 'text', field: 'payee', operator: 'contains', value: 'landlord' },
        { type: 'day_of_month', from: 28, to: 3, join: 'or' },
        { type: 'account', accountId: 'gone' },
      ],
    )}::jsonb)`,
  );
  await database.execute(
    sql`insert into recurring_transactions (id, name, frequency, sort_order, conditions, query) values ('s2', 'Gym', 'monthly', 1, ${JSON.stringify(
      [{ type: 'text', field: 'payee', operator: 'is', value: 'Gym' }],
    )}::jsonb, 'date >= 2026-01-01'), ('s3', 'Pool', 'monthly', 2, ${JSON.stringify([
      { type: 'text', field: 'payee', operator: 'is', value: 'Pool' },
      { type: 'text', field: 'payee', operator: 'is', value: 'Swim', join: 'or' },
    ])}::jsonb, 'date <= 2026-02-01')`,
  );
};

const conditionsConverted = async (database: Database) => {
  expect(await convertConditions(database)).toBe(4);
  const schedules = (await testApp.call.body('GET', '/recurring')) as {
    name: string;
    query: string;
  }[];
  expect(schedules.find((schedule) => schedule.name === 'Gym')?.query).toBe(
    'payee = Gym and date >= 2026-01-01',
  );
  expect(schedules.find((schedule) => schedule.name === 'Pool')?.query).toBe(
    '(payee = Pool or payee = Swim) and date <= 2026-02-01',
  );
  expect(await testApp.call.body('GET', '/rules')).toHaveProperty('[0]', {
    id: 'r1',
    name: 'Coffee',
    sortOrder: 0,
    enabled: true,
    query: 'payee ~~ "Bee Barbers" and not account = Joint',
    categoryId: null,
    transferAccountId: null,
    payee: 'Barber',
    memo: null,
  });
  expect(await testApp.call.body('GET', '/recurring')).toHaveProperty(
    '[0].query',
    'payee ~ landlord or ((day >= 28 or day <= 3) and account = gone)',
  );
  expect(await convertConditions(database)).toBe(0);
};

const oldFile = async () => {
  const response = await testApp.app.request('/api/export', {
    headers: { authorization: `Bearer ${testApp.call.token}` },
  });
  const file = (await response.json()) as { tables: Record<string, Record<string, unknown>[]> };
  const [rule] = file.tables['rules'] as [Record<string, unknown>];
  delete rule['query'];
  rule['conditions'] = [{ type: 'text', field: 'memo', operator: 'is', value: 'Haircut' }];
  const [rent, gym, pool] = file.tables['recurringTransactions'] as [
    Record<string, unknown>,
    Record<string, unknown>,
    Record<string, unknown>,
  ];
  Object.assign(rent, {
    query: 'payee ~ a or payee ~ b',
    matchFrom: '2026-01-01',
    endDate: '2026-06-30',
  });
  Object.assign(gym, {
    frequency: 'weekly',
    query: 'payee = Gym',
    matchFrom: null,
    endDate: '2026-06-30',
  });
  delete pool['query'];
  return file;
};

describe('rules and schedules from before the query language', () => {
  it('converts their conditions to queries, once, when the database opens and when an old export comes in', async () => {
    const { id: account } = await testApp.call.body('POST', '/accounts', {
      name: 'Joint',
      type: 'current',
      onBudget: true,
      startingBalance: 0,
    });
    const database = testApp.repository['database'];
    await oldConditions({ database, account });
    await conditionsConverted(database);
    const file = await oldFile();
    expect(
      await testApp.app.request('/api/import', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${testApp.call.token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(file),
      }),
    ).toHaveProperty('status', 200);
    expect(await testApp.call.body('GET', '/rules')).toHaveProperty('[0].query', 'memo = Haircut');
    const imported = (await testApp.call.body('GET', '/recurring')) as {
      name: string;
      query: string;
    }[];
    expect(imported.map((schedule) => [schedule.name, schedule.query])).toEqual([
      ['Rent', '(payee ~ a or payee ~ b) and date >= 2026-01-01 and date <= 2026-07-07'],
      ['Gym', 'payee = Gym and date <= 2026-07-03'],
      ['Pool', ''],
    ]);
  });
});
