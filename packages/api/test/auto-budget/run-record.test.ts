import { afterEach, describe, expect, it, vi } from 'vitest';
import { runRecord, RUN_TIMEOUT_MS, type SavedRun } from '#src/auto-budget/run-record.ts';
import { AutoBudgeter } from '#src/auto-budget/auto-budgeter.ts';
import { PotSync } from '#src/pot-sync/pot-sync.ts';
import { Warnings } from '#src/warnings/warnings.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { NOW } from '#test/support/now.ts';
import { category, seeded, spend, testApp } from '#test/support/review-fixes-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const STARTED = '2026-12-14T12:00:00.000Z';

const after = (ms: number) => new Date(Date.parse(STARTED) + ms);

const saved = (fields: Partial<SavedRun> = {}): SavedRun => ({
  id: 'run',
  trigger: { kind: 'manual' },
  startedAt: STARTED,
  finishedAt: null,
  outcome: null,
  error: null,
  ...fields,
});

describe('an auto budget run’s record', () => {
  it('says it’s running until it has had too long', () => {
    expect(runRecord(saved(), after(RUN_TIMEOUT_MS))).toMatchObject({
      status: 'running',
      error: null,
      finishedAt: null,
    });
    expect(runRecord(saved(), after(RUN_TIMEOUT_MS + 1))).toMatchObject({
      status: 'failed',
      error: 'It stopped before it finished',
    });
  });

  it('is done however long ago it finished, unless it failed', () => {
    const finishedAt = '2026-12-14T12:00:05.000Z';
    expect(runRecord(saved({ finishedAt }), after(RUN_TIMEOUT_MS * 2))).toMatchObject({
      status: 'done',
      error: null,
      finishedAt,
    });
    expect(runRecord(saved({ finishedAt, error: 'Broken' }), after(0))).toMatchObject({
      status: 'failed',
      error: 'Broken',
    });
  });
});

const now = () => NOW;

function budgeter() {
  const { repository, bank } = testApp;
  const pots = new PotSync({ repository, bank, now });
  return {
    pots,
    autoBudgeter: new AutoBudgeter({
      repository,
      pots,
      now,
      warnings: new Warnings({ repository, now, send: vi.fn() }),
    }),
  };
}

const salary = {
  accountId: 'a',
  imported: 1,
  income: [{ date: '2026-12-14', payee: 'ACME', amount: 100 }],
};

const via = { via: 'daily sync', origin: 'https://budget.test' } as const;

describe('auto budget after a sync', () => {
  it('runs only when switched on, for income or something overfunded', async () => {
    const { autoBudgeter } = budgeter();
    expect(await autoBudgeter.beforeSync()).toBeNull();
    expect(await autoBudgeter.afterSync({ ...via, results: [salary], before: null })).toBeNull();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    const before = await autoBudgeter.beforeSync();
    expect(before).not.toBeNull();
    expect(
      await autoBudgeter.afterSync({ ...via, results: [{ accountId: 'a', imported: 3 }], before }),
    ).toBeNull();
    const { runs } = await autoBudgeter.recent();
    expect(runs).toEqual([]);
    expect(await autoBudgeter.afterSync({ ...via, results: [salary], before })).not.toBeNull();
    expect(await autoBudgeter.recent()).toMatchObject({
      runs: [{ trigger: { kind: 'income' }, status: 'done' }],
      unseen: 1,
    });
  });

  it('leaves it to one that’s already running, and says so in the log', async () => {
    const { autoBudgeter } = budgeter();
    await testApp.call('PATCH', '/pots/settings', { autoBudgetOnIncome: true });
    const before = await autoBudgeter.beforeSync();
    vi.spyOn(testApp.repository.settings, 'claimLock').mockResolvedValue(false);
    vi.spyOn(Date, 'now').mockReturnValueOnce(0);
    const lines = captureLog();
    expect(await autoBudgeter.afterSync({ ...via, results: [salary], before })).toBeNull();
    expect(lines).toEqual([
      '[auto-budget] Skipped: another run was still going {"via":"daily sync"}',
    ]);
  });

  it('still budgets when the pots can’t be moved, and says why', async () => {
    const { pots, autoBudgeter } = budgeter();
    const food = await category('Food');
    await testApp.call('PUT', `/budget/2026-12/categories/${food.id}/target`, { amount: 300 });
    await spend({ accountId: seeded.current, amount: 500, extra: { categoryId: 'income' } });
    vi.spyOn(pots, 'run').mockRejectedValue(new Error('offline'));
    expect(await autoBudgeter.run()).toMatchObject({ pots: { error: 'offline' } });
    expect(await testApp.repository.assignments.getAssigned('2026-12', food.id)).toBe(300);
    expect(await autoBudgeter.recent()).toMatchObject({
      runs: [{ status: 'done', outcome: { pots: { moves: [], error: 'offline' } } }],
    });
  });
});
