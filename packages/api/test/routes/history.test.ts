import { INCOME_CATEGORY_ID } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import * as schema from '#src/db/schema.ts';
import { HISTORY_PAGE_SIZE } from '#src/routes/history.ts';
import { including } from '#test/support/matchers.ts';
import { perTest } from '#test/support/per-test.ts';
import { databaseOf } from '#test/support/repository.ts';
import type { Method } from '#test/support/response-types.ts';
import { createTestApp } from '#test/support/test-app.ts';

const testApp = perTest(() => createTestApp());

const history = async (query = '') => await testApp.call.body('GET', `/history?${query}`);

async function setUp() {
  const group = await testApp.call.body('POST', '/groups', { name: 'Everyday' });
  const { id: food } = await testApp.call.body('POST', '/categories', { groupId: group.id, name: 'Food' });
  const { id: fun } = await testApp.call.body('POST', '/categories', { groupId: group.id, name: 'Fun' });
  const account = await testApp.call.body('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 100_000 });
  expect(account.id).toBeTruthy();
  return { food, fun };
}

async function change({ minute, method, path, body }: { minute: number; method: Method; path: string; body?: unknown }) {
  testApp.setNow(new Date(Date.UTC(2026, 11, 14, 13, minute)));
  expect(await testApp.call.status(method, `/budget/2026-12${path}`, body)).toBe(200);
}

const database = () => databaseOf(testApp.repository);

const move = ({ id, createdAt, amount, more = {} }: { id: string; createdAt: string; amount: number; more?: Record<string, unknown> }) => ({
  id,
  potId: 'pot_bills',
  amount,
  dedupeId: id,
  status: 'done' as const,
  createdAt,
  ...more,
});

const inOrder = (list: { month: string; categoryId: string }[]) =>
  list.toSorted((first, second) => `${first.month}${first.categoryId}`.localeCompare(`${second.month}${second.categoryId}`));

describe('history', () => {
  it('keeps each change you make to the budget', async () => {
    const { food, fun } = await setUp();
    await change({ minute: 0, method: 'PUT', path: `/categories/${food}`, body: { amount: 5000 } });
    await change({ minute: 1, method: 'PUT', path: `/categories/${food}`, body: { amount: 5000 } });
    await change({ minute: 2, method: 'PUT', path: `/categories/${food}`, body: { amount: 3000 } });
    await change({ minute: 3, method: 'POST', path: '/move', body: { fromCategoryId: food, toCategoryId: fun, amount: 1000 } });
    await change({
      minute: 4,
      method: 'POST',
      path: '/move',
      body: { fromCategoryId: INCOME_CATEGORY_ID, toCategoryId: fun, amount: 500 },
    });
    await change({ minute: 5, method: 'POST', path: '/reset-available' });
    await change({ minute: 6, method: 'PUT', path: `/categories/${fun}`, body: { amount: 700 } });
    await change({ minute: 7, method: 'POST', path: '/reset' });
    await change({ minute: 8, method: 'POST', path: '/reset' });
    await testApp.call('PATCH', `/categories/${food}`, { name: 'Groceries' });

    const { entries, next } = await history('show=budget');
    expect(next).toBeNull();
    expect(entries.map((entry) => (entry.kind === 'budget' ? [entry.how, entry.changes] : [entry.kind]))).toEqual([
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
    const outcome = {
      available: 0,
      assigned: 0,
      left: 0,
      periods: [],
      steps: [],
      pots: { moves: [{ name: 'Bills', amount: 2000, error: null }], error: null },
    };
    const startedAt = '2026-12-14T09:00:00.000Z';
    await testApp.repository.autoBudgetRuns.startAutoBudgetRun({ id: 'run-1', trigger: { kind: 'manual' }, startedAt }, 30);
    await testApp.repository.autoBudgetRuns.finishAutoBudgetRun('run-1', { finishedAt: '2026-12-14T09:00:10.000Z', outcome, error: null });
    await database().insert(schema.accounts).values({ id: 'pot-account', name: 'Bills', type: 'savings', externalId: 'pot_bills' });
    await database()
      .insert(schema.potTransfers)
      .values([
        move({ id: 'by-the-run', createdAt: '2026-12-14T09:00:10.200Z', amount: 2000 }),
        move({ id: 'meanwhile', createdAt: '2026-12-14T09:00:05.000Z', amount: -300 }),
        move({
          id: 'later',
          createdAt: '2026-12-14T10:00:00.000Z',
          amount: 2000,
          more: { potId: 'pot_gone', status: 'failed', error: 'Refused' },
        }),
      ]);
    const ids = async (query: string) => {
      const { entries } = await history(query);
      return entries.map((entry) => entry.id);
    };
    const { entries } = await history();
    expect(entries).toEqual<unknown>([
      { id: 'later', at: '2026-12-14T10:00:00.000000Z', kind: 'pot', name: null, amount: 2000, error: 'Refused' },
      { id: 'meanwhile', at: '2026-12-14T09:00:05.000000Z', kind: 'pot', name: 'Bills', amount: -300, error: null },
      {
        id: 'run-1',
        at: '2026-12-14T09:00:00.000000Z',
        kind: 'auto',
        run: including({ id: 'run-1', startedAt, outcome: { ...outcome, putBack: 0 } }),
      },
    ]);
    expect(await ids('show=pots')).toEqual(['later', 'by-the-run', 'meanwhile']);
    expect(await ids('show=auto')).toEqual(['run-1']);
  });

  it('gives a page at a time, missing none that happened at the same moment', async () => {
    await setUp();
    const createdAt = '2026-12-14T09:00:00.123456Z';
    const rows = Array.from({ length: HISTORY_PAGE_SIZE + 3 }, (_item, index) => {
      const id = `move-${String(index).padStart(2, '0')}`;
      return { id, potId: 'pot', amount: 100, dedupeId: id, status: 'done' as const, createdAt };
    });
    await database().insert(schema.potTransfers).values(rows);
    const first = await history();
    expect(first.entries).toHaveLength(HISTORY_PAGE_SIZE);
    expect(first.next!).toEqual({ before: createdAt, beforeId: 'move-03' });
    const second = await history(new URLSearchParams(first.next!).toString());
    expect(second.entries.map((entry) => entry.id)).toEqual(['move-02', 'move-01', 'move-00']);
    expect(second.next).toBeNull();
    expect(await testApp.call.status('GET', `/history?before=${createdAt}`)).toBe(400);
    expect(await testApp.call.status('GET', '/history?show=nothing')).toBe(400);
  });

  it('says what was budgeted on each day, by you and by auto budget', async () => {
    const { food, fun } = await setUp();
    await change({ minute: 0, method: 'PUT', path: `/categories/${food}`, body: { amount: 5000 } });
    await change({ minute: 1, method: 'PUT', path: `/categories/${food}`, body: { amount: 3000 } });
    await change({ minute: 2, method: 'PUT', path: `/categories/${fun}`, body: { amount: 700 } });
    await change({ minute: 3, method: 'PUT', path: `/categories/${fun}`, body: { amount: 0 } });
    await testApp.call('PUT', `/budget/2026-12/categories/${fun}/target`, { amount: 2000 });
    testApp.setNow(new Date('2026-12-15T09:00:00Z'));
    const run = await testApp.call.body('POST', '/budget/auto');
    expect(run.steps.length).toBeGreaterThan(0);
    const steps = (month: string) =>
      run.steps
        .filter((step) => step.month === month)
        .map((step) => ({
          date: '2026-12-15',
          month,
          categoryId: step.categoryId,
          amount: step.amount,
        }));

    const all = await testApp.repository.history.listBudgetedSince('2026-12');
    expect(all[0]).toEqual({ date: '2026-12-14', month: '2026-12', categoryId: food, amount: 3000 });
    expect(inOrder(all.slice(1))).toEqual(inOrder([...steps('2026-12'), ...steps('2027-01')]));
    expect(await testApp.repository.history.listBudgetedSince('2027-02')).toEqual([]);
  });

  it('counts what was budgeted for a category once, whatever it or another is called later', async () => {
    const { food, fun } = await setUp();
    await change({ minute: 0, method: 'PUT', path: `/categories/${food}`, body: { amount: 5000 } });
    await testApp.call.body('PATCH', `/categories/${food}`, { name: 'Groceries' });
    await testApp.call.body('PATCH', `/categories/${fun}`, { name: 'Food' });
    expect(await testApp.repository.history.listBudgetedSince('2026-12')).toEqual([
      { date: '2026-12-14', month: '2026-12', categoryId: food, amount: 5000 },
    ]);
    const { entries } = await history();
    expect(entries).toMatchObject([{ kind: 'budget' }]);
    expect(entries[0]).toHaveProperty('changes', [{ name: 'Food', amount: 5000 }]);
  });

  it('finds the category of a change kept by an earlier version by its name, and only once', async () => {
    const { food, fun } = await setUp();
    await testApp.call.body('PATCH', `/categories/${fun}`, { name: 'Food' });
    const changes = [
      { name: 'Food', amount: 5000 },
      { name: 'Deleted', amount: 100 },
    ];
    const kept = { id: 'earlier', month: '2026-12', how: 'assign' as const, changes, createdAt: '2026-12-14T09:00:00Z' };
    await database().insert(schema.budgetMoves).values(kept);
    const budgeted = await testApp.repository.history.listBudgetedSince('2026-12');
    expect(budgeted).toMatchObject([{ amount: 5000 }]);
    expect([food, fun]).toContain(budgeted[0]!.categoryId);
  });
});
