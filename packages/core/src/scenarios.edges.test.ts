import { describe, expect, it } from 'vitest';
import {
  scenarioMonth,
  scenarioTargetIn,
  setScenarioSnooze,
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  applyScenario,
  restoreSchedule,
  savePayment,
  stopSchedule,
  type CategoryTarget,
  type RecurringTransaction,
  type ScenarioOverlay,
  type ScenarioPayment,
} from './index.ts';
import { budget, schedule, today } from './testing/fixtures.ts';

describe('scenarios', () => {
  const payment = (fields: Partial<ScenarioPayment> = {}): ScenarioPayment => ({
    id: 'p',
    name: 'New',
    amount: -1000,
    date: '2027-02-10',
    frequency: 'monthly',
    until: null,
    categoryId: 'bills',
    recurringId: null,
    fromTarget: false,
    isSalary: false,
    ...fields,
  });
  const targets: CategoryTarget[] = [
    { categoryId: 'bills', month: '2026-12', amount: 100 },
    { categoryId: 'bills', month: '2027-03', amount: 300 },
    { categoryId: 'fun', month: '2027-01', amount: 900 },
  ];
  const laid = (overlay: Partial<ScenarioOverlay>) =>
    applyScenario({ budget: budget({ targets }), recurring: [], matches: [] }, { ...EMPTY_OVERLAY, ...overlay }, today).budget.targets;

  it('goes back after a target that ends to what the category would have had, leaving others alone', () => {
    const own = {
      month: '2027-01',
      amount: 200,
      kind: 'monthly',
      mode: 'refill',
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    } as const;
    const amounts = (until: string | null) =>
      laid({ targets: [{ categoryId: 'bills', until, ...own }] })
        .filter(({ categoryId }) => categoryId === 'bills')
        .map(({ month, amount }) => `${month} ${String(amount)}`)
        .sort();
    expect(amounts('2027-01')).toEqual(['2026-12 100', '2027-01 200', '2027-02 100', '2027-03 300']);
    // One of its own starts the month after, so there's nothing to go back to.
    expect(amounts('2027-02')).toEqual(['2026-12 100', '2027-01 200', '2027-03 300']);
    expect(amounts(null)).toEqual(['2026-12 100', '2027-01 200']);
    const all = laid({ targets: [{ categoryId: 'bills', until: '2027-02', ...own }] });
    expect(all.filter(({ categoryId }) => categoryId === 'fun')).toEqual([targets[2]]);
  });

  it('stops, replaces and restores each schedule by itself', () => {
    const other = { recurringId: 'other', from: '2027-01-01' };
    const once = stopSchedule({ ...EMPTY_OVERLAY, stopped: [other] }, { id: 'gym', frequency: 'monthly' }, '2027-02');
    const again = stopSchedule(once, { id: 'gym', frequency: 'monthly' }, '2027-03');
    expect(again.stopped).toEqual([other, { recurringId: 'gym', from: '2027-03-01' }]);
    const replaced = savePayment(again, payment({ recurringId: 'gym', date: '2027-04-10' }), schedule('gym'), '2027-04');
    expect(replaced.stopped).toEqual([other, { recurringId: 'gym', from: '2027-04-01' }]);
    expect(restoreSchedule(replaced, 'gym')).toMatchObject({ stopped: [other], payments: [] });
  });

  it('counts only the schedule’s own payments as paying what stands in for it', () => {
    const matches = [
      { recurringId: 'gym', date: '2026-12-01' },
      { recurringId: 'rent', date: '2026-12-02' },
      { recurringId: null, date: '2026-12-03' },
    ];
    const overlay = { ...EMPTY_OVERLAY, payments: [payment({ recurringId: 'gym' }), payment({ id: 'q' })] };
    expect(applyScenario({ budget: budget(), recurring: [], matches }, overlay, today).matches).toEqual([
      ...matches,
      { recurringId: 'scenario:p', date: '2026-12-01' },
    ]);
  });
});

describe('scenarios, category by category', () => {
  const payment = (fields: Partial<ScenarioPayment>): ScenarioPayment => ({
    id: 'p',
    name: 'New',
    amount: -1000,
    date: '2027-01-10',
    frequency: 'monthly',
    until: null,
    categoryId: 'fun',
    recurringId: null,
    fromTarget: false,
    isSalary: false,
    ...fields,
  });
  const own = { kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' } as const;

  it('replaces the budget’s own targets from its month to its last, and not another category’s there', () => {
    const targets = [
      { categoryId: 'bills', month: '2027-02', amount: 200 },
      { categoryId: 'fun', month: '2027-04', amount: 400 },
    ];
    const overlay = { ...EMPTY_OVERLAY, targets: [{ categoryId: 'bills', month: '2027-01', until: '2027-03', amount: 900, ...own }] };
    const laid = applyScenario({ budget: budget({ targets }), recurring: [], matches: [] }, overlay, today).budget.targets;
    expect(laid.map(({ categoryId, month, amount }) => [categoryId, month, amount])).toEqual([
      ['fun', '2027-04', 400],
      ['bills', '2027-01', 900],
      ['bills', '2027-04', 200],
    ]);
  });

  it('wakes a target only in its own month', () => {
    const snoozes = [
      { categoryId: 'fun', month: '2027-01' },
      { categoryId: 'fun', month: '2027-02' },
      { categoryId: 'bills', month: '2027-01' },
    ];
    const overlay = { ...EMPTY_OVERLAY, snoozes: [{ categoryId: 'fun', month: '2027-01', snoozed: false }] };
    const applied = applyScenario({ budget: budget({ snoozes }), recurring: [], matches: [] }, overlay, today);
    expect(applied.budget.snoozes).toEqual(snoozes.slice(1));
    const both = setScenarioSnooze(overlay, budget({ snoozes }), 'bills', '2027-01', false);
    expect(both.snoozes).toEqual([...overlay.snoozes, { categoryId: 'bills', month: '2027-01', snoozed: false }]);
    expect(
      scenarioTargetIn(
        { ...EMPTY_OVERLAY, targets: [{ categoryId: 'fun', month: '2027-01', until: null, amount: 1, ...own }] },
        'bills',
        '2027-01',
      ),
    ).toBeNull();
  });

  it('gives only payments out a category of their own beside its target', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 500 }];
    const base = { budget: budget({ targets }), recurring: [] as RecurringTransaction[], matches: [] };
    const categoryOf = (fields: Partial<ScenarioPayment>) =>
      applyScenario(base, { ...EMPTY_OVERLAY, payments: [payment(fields)] }, today).recurring[0]?.categoryId;
    expect(categoryOf({})).toBe('scenario:p');
    expect(categoryOf({ amount: 1000 })).toBe('fun');
    expect(categoryOf({ categoryId: 'gone' })).toBeNull();
    expect(categoryOf({ categoryId: INCOME_CATEGORY_ID, amount: 1000 })).toBe(INCOME_CATEGORY_ID);
  });

  it('asks only for a longer target’s share, whatever is paid from it', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 12000, kind: 'yearly', mode: 'add', dueDate: '2027-11-15', unit: 'year' },
    ];
    const recurring = [schedule('Bill', { categoryId: 'fun', amount: -9000, anchorDate: '2026-12-10' })];
    const cell = scenarioMonth({ budget: budget({ targets }), recurring }, EMPTY_OVERLAY, '2026-12', today).cells.get('fun');
    expect(cell).toMatchObject({ target: 1000, payments: 9000, need: 1000 });
  });

  it('stops a four-weekly schedule from the start of the month its replacement comes in', () => {
    const saved = savePayment(EMPTY_OVERLAY, payment({ recurringId: 'gym' }), schedule('gym', { frequency: 'every 4 weeks' }), null);
    expect(saved.stopped).toEqual([{ recurringId: 'gym', from: '2027-01-01' }]);
  });
});
