import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  type BudgetCategoryLine,
  computeBudget,
  type BudgetInput,
  type CategoryTarget,
  EMPTY_OVERLAY,
  forecast,
  givenUpAfterAdding,
  givenUpAfterTaking,
  linesOf,
  required,
  withGivenUp,
} from '#src/index.ts';
import { income, simpleBudget } from '#test/support/fixtures.ts';

const monthly: CategoryTarget = {
  categoryId: 'fun',
  month: '2026-12',
  amount: 10_000,
  mode: 'add',
};
const weekly: CategoryTarget = {
  ...monthly,
  amount: 2500,
  kind: 'weekly',
  unit: 'week',
  dueDate: '2026-12-01',
};
const yearly: CategoryTarget = {
  ...monthly,
  amount: 60_000,
  kind: 'yearly',
  unit: 'year',
  dueDate: '2027-05-31',
};

const withFun = ({
  target,
  assigned,
  givenUp,
}: {
  target: CategoryTarget;
  assigned: number;
  givenUp: number;
}): BudgetInput =>
  simpleBudget({
    targets: [target],
    assignments: [{ month: '2026-12', categoryId: 'fun', amount: assigned }],
    givenUp: [{ month: '2026-12', categoryId: 'fun', amount: givenUp }],
    transactions: [income(500_000)],
  });

const funIn = (
  input: BudgetInput,
  { month = '2026-12', current = '2026-12' } = {},
): BudgetCategoryLine =>
  required(linesOf(computeBudget({ input, month, current })).find((line) => line.id === 'fun'));

describe('a target whose category had money moved out', () => {
  it('asks for that much less, in that month only', () => {
    const budget = withFun({ target: monthly, assigned: 7000, givenUp: 3000 });
    expect(funIn(budget)).toMatchObject({
      target: 7000,
      targetFunded: 7000,
      targetGivenUp: 3000,
      targetProgress: { saved: 7000, total: 7000, due: 7000 },
      targetRule: { amount: 10_000 },
    });
    expect(funIn(budget, { month: '2027-01' })).toMatchObject({ target: 10_000, targetGivenUp: 0 });
    expect(linesOf(computeBudget({ input: budget, month: '2026-12' }))[0]).toMatchObject({
      targetGivenUp: 0,
    });
  });

  it('is funded, not short, when more was moved out than it asks for', () => {
    expect(funIn(withFun({ target: monthly, assigned: -5000, givenUp: 15_000 }))).toMatchObject({
      target: 0,
      targetFunded: 0,
    });
  });

  it('spreads what a longer target gave up over the months left', () => {
    const budget = withFun({ target: yearly, assigned: 7000, givenUp: 3000 });
    expect(funIn(budget)).toMatchObject({
      target: 7000,
      targetFunded: 7000,
      targetProgress: { saved: 7000, total: 60_000, due: 7000 },
    });
    expect(funIn(budget, { month: '2027-01', current: '2027-01' })).toMatchObject({
      target: 10_600,
      targetProgress: { due: 17_600 },
    });
    expect(funIn(budget, { month: '2027-01' })).toMatchObject({ targetLikely: 10_600 });
    expect(funIn(withFun({ target: yearly, assigned: -5000, givenUp: 15_000 }))).toMatchObject({
      target: 0,
      targetFunded: 0,
      targetProgress: { saved: -5000, due: 0 },
    });
  });

  it('still asks for nothing once it’s past its only date', () => {
    const once: CategoryTarget = {
      ...yearly,
      month: '2026-10',
      dueDate: '2026-11-20',
      repeat: false,
    };
    expect(funIn(withFun({ target: once, assigned: -500, givenUp: 500 }))).toMatchObject({
      target: 0,
      targetFunded: 0,
    });
  });

  it('comes off a weekly target’s first times in the forecast, and no more than once', () => {
    const { events } = forecast({
      today: '2026-12-01',
      months: 0,
      opening: 0,
      recurring: [],
      matches: [],
      budget: { ...withFun({ target: weekly, assigned: 0, givenUp: 6000 }), transactions: [] },
    });
    const times = events.filter((event) => event.kind === 'target');
    expect(times.map(({ date, target, short }) => [date, Math.abs(Number(target)), short])).toEqual(
      [
        ['2026-12-01', 0, 0],
        ['2026-12-08', 0, 0],
        ['2026-12-15', 1500, 1500],
        ['2026-12-22', 2500, 2500],
        ['2026-12-29', 2500, 2500],
      ],
    );
  });

  it('forgets it in a scenario that sets another target from that month', () => {
    const budget = withFun({ target: monthly, assigned: 7000, givenUp: 3000 });
    const laidOver = (month: string, ...categoryIds: string[]) => {
      const targets = categoryIds.map(
        (categoryId) =>
          ({
            ...weekly,
            categoryId,
            month,
            mode: 'add',
            dueDate: '2026-12-01',
            repeat: true,
            every: 1,
            until: null,
          }) as const,
      );
      const overlay = {
        ...EMPTY_OVERLAY,
        targets: targets.map((target) => ({ ...target, kind: 'weekly', unit: 'week' }) as const),
      };
      return applyScenario({
        input: { budget, recurring: [], matches: [] },
        overlay,
        today: '2026-12-10',
      }) as {
        budget: BudgetInput;
      };
    };
    expect(laidOver('2026-12', 'fun').budget.givenUp).toEqual([]);
    expect(laidOver('2026-12', 'fun', 'bills').budget.givenUp).toEqual([]);
    expect(laidOver('2027-01', 'fun').budget.givenUp).toEqual(budget.givenUp);
    expect(laidOver('2026-12', 'bills').budget.givenUp).toEqual(budget.givenUp);
  });
});

describe('givenUpAfterTaking', () => {
  it.each([
    {
      name: 'all of it from a target just met',
      target: 10_000,
      targetFunded: 10_000,
      taken: 3000,
      givenUp: 3000,
    },
    {
      name: 'only what goes below the target',
      target: 10_000,
      targetFunded: 12_000,
      taken: 3000,
      givenUp: 1000,
    },
    {
      name: 'none of it while there’s spare',
      target: 10_000,
      targetFunded: 15_000,
      taken: 3000,
      givenUp: 0,
    },
    {
      name: 'no more than was taken when already short',
      target: 10_000,
      targetFunded: 5000,
      taken: 3000,
      givenUp: 3000,
    },
    { name: 'none without a target', target: null, targetFunded: 0, taken: 3000, givenUp: 0 },
  ])('remembers $name', ({ taken, givenUp, ...line }) => {
    expect(givenUpAfterTaking(line, taken)).toBe(givenUp);
    expect(givenUpAfterTaking({ ...line, targetGivenUp: 200 }, taken)).toBe(givenUp + 200);
  });
});

describe('givenUpAfterAdding', () => {
  it('takes off what was added, and nothing for money taken away', () => {
    expect(givenUpAfterAdding({ targetGivenUp: 3000 }, 1000)).toBe(2000);
    expect(givenUpAfterAdding({ targetGivenUp: 3000 }, 5000)).toBe(0);
    expect(givenUpAfterAdding({ targetGivenUp: 3000 }, -1000)).toBe(3000);
    expect(givenUpAfterAdding({}, 1000)).toBe(0);
  });
});

describe('withGivenUp', () => {
  const before = {
    ...funIn(withFun({ target: monthly, assigned: 7000, givenUp: 0 })),
    surplus: -3000,
  };

  it('shows a line as it will be worked out', () => {
    const after = {
      ...funIn(withFun({ target: monthly, assigned: 7000, givenUp: 3000 })),
      targetProgress: before.targetProgress,
    };
    expect(withGivenUp(before, 3000)).toMatchObject({ ...after, surplus: 0 });
    expect(withGivenUp(withGivenUp(before, 3000), 0)).toEqual(before);
    expect(withGivenUp({ ...before, targetLikely: 2000 }, 3000)).toMatchObject({ targetLikely: 0 });
  });

  it('leaves what a longer target has beyond its total, and a line with no target', () => {
    const saving = {
      ...funIn(withFun({ target: yearly, assigned: 7000, givenUp: 0 })),
      surplus: -53_000,
    };
    expect(withGivenUp(saving, 3000)).toMatchObject({ target: 7000, surplus: -53_000 });
    const none = { ...before, target: null, targetRule: null };
    expect(withGivenUp(none, 3000)).toBe(none);
    expect(withGivenUp(before, 0)).toBe(before);
    const unknown = Object.fromEntries(
      Object.entries(before).filter(([field]) => field !== 'targetGivenUp'),
    );
    expect(withGivenUp(unknown as unknown as BudgetCategoryLine, 3000)).toMatchObject({
      target: 7000,
      targetGivenUp: 3000,
    });
  });
});
