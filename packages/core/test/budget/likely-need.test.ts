import { describe, expect, it } from 'vitest';
import { type BudgetInput, computeBudget } from '#src/index.ts';
import { input, spend } from '#test/support/budget.ts';

const rent = ({
  overrides,
  month,
  current = '2026-12',
}: {
  overrides: Partial<BudgetInput>;
  month: string;
  current?: string;
}) =>
  computeBudget({ input: input(overrides), month, current })
    .groups.flatMap((group) => group.categories)
    .find((category) => category.id === 'rent');

describe('what a longer target will likely ask of a month still to come', () => {
  const yearly = {
    kind: 'yearly' as const,
    mode: 'refill' as const,
    amount: 10_000,
    dueDate: '2027-04-01',
    repeat: true,
    every: 1,
    unit: 'year' as const,
  };
  const target = { ...yearly, categoryId: 'rent', month: '2026-12' };
  const twenty = [{ month: '2026-12', categoryId: 'rent', amount: 2000 }];

  it('takes the months before to have met the target, and its money to be spent when due', () => {
    expect(
      rent({ overrides: { targets: [target], assignments: twenty }, month: '2027-11' }),
    ).toMatchObject({
      target: 1334,
      targetLikely: 833,
    });

    expect(
      rent({ overrides: { targets: [target], assignments: twenty }, month: '2027-01' }),
    ).toMatchObject({
      target: 2000,
      targetLikely: 2000,
    });
    expect(
      rent({ overrides: { targets: [target], assignments: twenty }, month: '2027-03' }),
    ).toMatchObject({
      target: 4000,
      targetLikely: 2000,
    });
    expect(
      rent({ overrides: { targets: [target], assignments: twenty }, month: '2027-05' }),
    ).toMatchObject({ targetLikely: 834 });
  });

  it('works the same for money set aside', () => {
    const targets = [{ ...target, mode: 'add' as const }];
    expect(rent({ overrides: { targets }, month: '2027-11' })).toMatchObject({
      target: 1667,
      targetLikely: 833,
    });

    const assignments = [{ month: '2027-05', categoryId: 'rent', amount: 7000 }];
    expect(rent({ overrides: { targets, assignments }, month: '2027-06' })).toMatchObject({
      targetLikely: 273,
    });
  });

  it('counts what was left over going into this month, and this month’s spending', () => {
    const assignments = [{ month: '2026-11', categoryId: 'rent', amount: 6000 }];
    expect(rent({ overrides: { targets: [target], assignments }, month: '2027-01' })).toMatchObject(
      { targetLikely: 800 },
    );
    const transactions = [spend({ date: '2026-12-05', categoryId: 'rent', amount: 4000 })];
    expect(
      rent({ overrides: { targets: [target], assignments, transactions }, month: '2027-01' }),
    ).toMatchObject({ targetLikely: 1800 });
  });

  it('doesn’t take what was already spent off twice in the month it’s due', () => {
    const assignments = [{ month: '2027-03', categoryId: 'rent', amount: 12_000 }];
    const transactions = [spend({ date: '2027-04-01', categoryId: 'rent', amount: 10_000 })];

    expect(
      rent({
        overrides: { targets: [target], assignments, transactions },
        month: '2027-05',
        current: '2027-04',
      }),
    ).toMatchObject({
      targetLikely: 667,
    });
  });

  it('allows for snoozed months, and months before the target was set', () => {
    const snoozes = [{ categoryId: 'rent', month: '2027-01' }];
    expect(rent({ overrides: { targets: [target], snoozes }, month: '2027-02' })).toMatchObject({
      targetLikely: 2500,
    });
    expect(
      rent({ overrides: { targets: [{ ...target, month: '2027-02' }] }, month: '2027-03' }),
    ).toMatchObject({ targetLikely: 3333 });
  });

  it('is left out for this month, months gone by and shorter targets', () => {
    expect(rent({ overrides: { targets: [target] }, month: '2026-12' })?.targetLikely).toBeNull();
    expect(
      rent({ overrides: { targets: [target] }, month: '2026-12', current: '2027-01' })
        ?.targetLikely,
    ).toBeNull();
    expect(
      rent({
        overrides: { targets: [{ categoryId: 'rent', month: '2026-12', amount: 5000 }] },
        month: '2027-02',
      })?.targetLikely,
    ).toBeNull();
    expect(rent({ overrides: {}, month: '2027-02' })?.targetLikely).toBeNull();
  });
});
