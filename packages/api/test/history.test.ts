import { INCOME_CATEGORY_ID } from '@budget/core';
import { afterEach, describe, expect, it } from 'vitest';
import * as schema from '../src/db/schema.ts';
import { HISTORY_PAGE_SIZE } from '../src/routes/history.ts';
import { createTestApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof createTestApp>>;
afterEach(() => t.close());

const history = async (query = '') => (await t.call('GET', `/history${query}`)).body;

async function setUp() {
  t = await createTestApp();
  const group = (await t.call('POST', '/groups', { name: 'Everyday' })).body;
  const food = (await t.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id as string;
  const fun = (await t.call('POST', '/categories', { groupId: group.id, name: 'Fun' })).body.id as string;
  const account = (await t.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 100000 })).body;
  expect(account.id).toBeTruthy();
  return { food, fun };
}

/** Changes made to the budget a minute apart, so they have an order. */
async function change(minute: number, method: string, path: string, body?: unknown) {
  t.setNow(new Date(Date.UTC(2026, 11, 14, 13, minute)));
  expect((await t.call(method, `/budget/2026-12${path}`, body)).status).toBe(200);
}

/** The database the app's repository reads and writes. */
const db = () => (t.repository as unknown as { db: import('../src/db/client.ts').Database }).db;

describe('history', () => {
  it('keeps each change you make to the budget', async () => {
    const { food, fun } = await setUp();
    await change(0, 'PUT', `/categories/${food}`, { amount: 5000 });
    // The same again changes nothing, so there's nothing to say.
    await change(1, 'PUT', `/categories/${food}`, { amount: 5000 });
    await change(2, 'PUT', `/categories/${food}`, { amount: 3000 });
    await change(3, 'POST', '/move', { fromCategoryId: food, toCategoryId: fun, amount: 1000 });
    await change(4, 'POST', '/move', { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: fun, amount: 500 });
    await change(5, 'POST', '/reset-available');
    await change(6, 'PUT', `/categories/${fun}`, { amount: 700 });
    await change(7, 'POST', '/reset');
    await change(8, 'POST', '/reset');
    // It keeps the name each had then.
    await t.call('PATCH', `/categories/${food}`, { name: 'Groceries' });

    const { entries, next } = await history('?show=budget');
    expect(next).toBeNull();
    expect(entries.map(({ how, changes }: { how: string; changes: unknown }) => [how, changes])).toEqual([
      ['reset assigned', [{ name: 'Fun', amount: -700 }]],
      ['assign', [{ name: 'Fun', amount: 700 }]],
      [
        'reset available',
        [
          { name: 'Food', amount: -2000 },
          { name: 'Fun', amount: -1500 },
        ],
      ],
      ['move', [{ name: 'Fun', amount: 500 }]],
      [
        'move',
        [
          { name: 'Food', amount: -1000 },
          { name: 'Fun', amount: 1000 },
        ],
      ],
      ['assign', [{ name: 'Food', amount: -2000 }]],
      ['assign', [{ name: 'Food', amount: 5000 }]],
    ]);
    expect(entries[0]).toMatchObject({ kind: 'budget', month: '2026-12', at: '2026-12-14T13:07:00.000000Z' });
  });

  it('lists auto budget’s runs, and the pot moves none of them made', async () => {
    await setUp();
    const outcome = { pots: { moves: [{ name: 'Bills', amount: 2000, error: null }], error: null } };
    const startedAt = '2026-12-14T09:00:00.000Z';
    await t.repository.autoBudgetRuns.startAutoBudgetRun({ id: 'run-1', trigger: { kind: 'manual' }, startedAt }, 30);
    await t.repository.autoBudgetRuns.finishAutoBudgetRun('run-1', { finishedAt: '2026-12-14T09:00:10.000Z', outcome, error: null });
    await db().insert(schema.accounts).values({ id: 'pot-account', name: 'Bills', type: 'savings', externalId: 'pot_bills' });
    const move = (id: string, createdAt: string, amount: number, more = {}) => ({
      ...{ id, potId: 'pot_bills', amount, dedupeId: id, status: 'done' as const, createdAt },
      ...more,
    });
    await db()
      .insert(schema.potTransfers)
      .values([
        move('by-the-run', '2026-12-14T09:00:10.200Z', 2000),
        move('meanwhile', '2026-12-14T09:00:05.000Z', -300),
        move('later', '2026-12-14T10:00:00.000Z', 2000, { potId: 'pot_gone', status: 'failed', error: 'Refused' }),
      ]);
    const ids = async (query: string) => (await history(query)).entries.map((entry: { id: string }) => entry.id);
    const { entries } = await history();
    expect(entries).toEqual([
      { id: 'later', at: '2026-12-14T10:00:00.000000Z', kind: 'pot', name: null, amount: 2000, error: 'Refused' },
      { id: 'meanwhile', at: '2026-12-14T09:00:05.000000Z', kind: 'pot', name: 'Bills', amount: -300, error: null },
      { id: 'run-1', at: '2026-12-14T09:00:00.000000Z', kind: 'auto', run: expect.objectContaining({ id: 'run-1', startedAt, outcome }) },
    ]);
    // On their own, every pot move is there.
    expect(await ids('?show=pots')).toEqual(['later', 'by-the-run', 'meanwhile']);
    expect(await ids('?show=auto')).toEqual(['run-1']);
  });

  it('gives a page at a time, missing none that happened at the same moment', async () => {
    await setUp();
    const createdAt = '2026-12-14T09:00:00.123456Z';
    const rows = Array.from({ length: HISTORY_PAGE_SIZE + 3 }, (_, index) => {
      const id = `move-${String(index).padStart(2, '0')}`;
      return { id, potId: 'pot', amount: 100, dedupeId: id, status: 'done' as const, createdAt };
    });
    await db().insert(schema.potTransfers).values(rows);
    const first = await history();
    expect(first.entries).toHaveLength(HISTORY_PAGE_SIZE);
    expect(first.next).toEqual({ before: createdAt, beforeId: 'move-03' });
    const second = await history(`?${String(new URLSearchParams(first.next))}`);
    expect(second.entries.map((entry: { id: string }) => entry.id)).toEqual(['move-02', 'move-01', 'move-00']);
    expect(second.next).toBeNull();
    expect((await t.call('GET', `/history?before=${createdAt}`)).status).toBe(400);
    expect((await t.call('GET', '/history?show=nothing')).status).toBe(400);
  });

  it('says what was budgeted on each day, by you and by auto budget', async () => {
    const { food, fun } = await setUp();
    await change(0, 'PUT', `/categories/${food}`, { amount: 5000 });
    await change(1, 'PUT', `/categories/${food}`, { amount: 3000 });
    // Put back the same day, so nothing changed.
    await change(2, 'PUT', `/categories/${fun}`, { amount: 700 });
    await change(3, 'PUT', `/categories/${fun}`, { amount: 0 });
    await t.call('PUT', `/budget/2026-12/categories/${fun}/target`, { amount: 2000 });
    t.setNow(new Date('2026-12-15T09:00:00Z'));
    const run = (await t.call('POST', '/budget/auto')).body;
    expect(run.steps.length).toBeGreaterThan(0);
    const steps = (month: string) =>
      run.steps
        .filter((step: { month: string }) => step.month === month)
        .map((step: { categoryId: string; amount: number }) => ({
          date: '2026-12-15',
          month,
          categoryId: step.categoryId,
          amount: step.amount,
        }));

    const all = await t.repository.history.budgetedSince('2026-12');
    expect(all[0]).toEqual({ date: '2026-12-14', month: '2026-12', categoryId: food, amount: 3000 });
    // Those of one day come in any order.
    const inOrder = (list: { month: string; categoryId: string }[]) =>
      [...list].sort((a, b) => `${a.month}${a.categoryId}`.localeCompare(`${b.month}${b.categoryId}`));
    expect(inOrder(all.slice(1))).toEqual(inOrder([...steps('2026-12'), ...steps('2027-01')]));
    expect(await t.repository.history.budgetedSince('2027-02')).toEqual([]);
  });
});
