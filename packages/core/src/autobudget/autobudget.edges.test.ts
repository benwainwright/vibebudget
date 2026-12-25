import { describe, expect, it } from 'vitest';
import { INCOME_CATEGORY_ID, autoBudget, type BudgetInput, type CategoryTarget, type RecurringTransaction } from '../index.ts';
import { budget, income, schedule, today } from '../test/fixtures.ts';

const plan = ({ input, schedules, on }: { input: BudgetInput; schedules: RecurringTransaction[]; on: string }) =>
  autoBudget({ budget: input, schedules, paid: new Map(), today: on });

const pay = (anchorDate: string) => schedule('Pay', { isSalary: true, amount: 100_000, anchorDate, categoryId: INCOME_CATEGORY_ID });

describe('auto budget, a day or a penny either way', () => {
  it('counts a share given once the next month is under way as already there for the next share', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-11', amount: 12_000, kind: 'custom', mode: 'refill', dueDate: '2027-06-10', repeat: false },
    ];
    const input = budget({
      targets,
      assignments: [{ month: '2026-11', categoryId: 'fun', amount: 1000 }],
      transactions: [income(101_000, '2026-11-01')],
    });

    const given = plan({ input, schedules: [pay('2027-01-05')], on: '2026-12-02' }).assignments;
    expect(given.slice(0, 2)).toEqual([
      { month: '2026-12', categoryId: 'fun', amount: 1572 },
      { month: '2027-01', categoryId: 'fun', amount: 1572 },
    ]);
  });

  it('funds next month’s targets up to the day before the next pay day, and says what each is for', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 1000, kind: 'weekly', mode: 'add', dueDate: '2026-12-17', unit: 'week' },
    ];
    const input = budget({ targets, transactions: [income(4000)] });
    const dates = (next: string) =>
      plan({ input, schedules: [pay(next)], on: today }).steps.map(({ reason, amount }) =>
        reason.kind === 'target' ? [reason.date, reason.goal, amount] : [],
      );

    expect(dates('2027-01-08').map(([date]) => date)).toEqual(['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24']);
    const funded = plan({ input: { ...input, transactions: [income(6000)] }, schedules: [pay('2027-01-08')], on: today }).steps;
    expect(funded.map(({ reason }) => (reason.kind === 'target' ? [reason.date, reason.goal, reason.had] : []))).toEqual([
      ['2026-12-03', 1000, 0],
      ['2026-12-10', 2000, 1000],
      ['2026-12-17', 3000, 2000],
      ['2026-12-24', 4000, 3000],
      ['2026-12-31', 5000, 4000],
      ['2027-01-07', 1000, 0],
    ]);
  });
});
