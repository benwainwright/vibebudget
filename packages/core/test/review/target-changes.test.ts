import { describe, expect, it } from 'bun:test';
import { computeBudget, listLinesOf, planTargetChanges, summariseTargetChanges, type BudgetInput, type TargetChange } from '#src/index.ts';
import { income, simpleBudget } from '#test/support/fixtures.ts';

const TODAY = '2027-01-02';
const [JAN, FEB, MAR] = ['2027-01', '2027-02', '2027-03'] as const;

const assign = (categoryId: string, amounts: Record<string, number>) =>
  Object.entries(amounts).map(([month, amount]) => ({ month, categoryId, amount }));

const FUNDED = [...assign('fun', { [JAN]: 10_000, [FEB]: 10_000, [MAR]: 10_000 }), ...assign('bills', { [JAN]: 5000, [MAR]: 7000 })];

const build = (fields: Partial<BudgetInput> & { ids?: string[] } = {}): BudgetInput =>
  simpleBudget({
    assignments: FUNDED,
    targets: [{ categoryId: 'fun', month: '2026-09', amount: 10_000 }],
    transactions: [income(42_000, '2027-01-01')],
    ...fields,
  });

interface PlanOf {
  budget?: BudgetInput;
  changes: TargetChange[];
  canTakeFromLater?: boolean;
}

const plan = ({ budget = build(), changes, canTakeFromLater = false }: PlanOf) =>
  planTargetChanges({ budget, changes, today: TODAY, canTakeFromLater });

const fun = (amount: number): TargetChange => ({ categoryId: 'fun', amount });

const readLine = (budget: BudgetInput, month: string) =>
  listLinesOf(computeBudget({ input: budget, month, current: JAN })).find(({ id }) => id === 'fun');

describe('lowering a target', () => {
  it('takes back what each funded month no longer needs, and nothing else', () => {
    expect(plan({ changes: [fun(6000)] })).toEqual({
      moves: assign('fun', { [JAN]: -4000, [FEB]: -4000, [MAR]: -4000 }),
      short: 0,
    });
  });

  it('takes back no more than the month was given, leaving what earlier months left over', () => {
    const budget = build({ assignments: assign('fun', { '2026-12': 7000, [JAN]: 3000 }) });
    expect(plan({ budget, changes: [fun(2000)] }).moves).toEqual(assign('fun', { [JAN]: -3000 }));
  });

  it('leaves money beyond the old target alone', () => {
    const budget = build({ assignments: assign('fun', { [FEB]: 15_000 }) });
    expect(plan({ budget, changes: [fun(6000)] }).moves).toEqual(assign('fun', { [FEB]: -4000 }));
  });

  it('takes only what is there, where a month was part funded or already spent', () => {
    const budget = build({
      assignments: assign('fun', { [JAN]: 10_000, [FEB]: 7000, [MAR]: 3000 }),
      transactions: [income(42_000, '2027-01-01'), { date: '2027-01-02', amount: -8500, categoryId: 'fun' }],
    });
    expect(plan({ budget, changes: [fun(6000)] }).moves).toEqual(assign('fun', { [JAN]: -1500, [FEB]: -1000 }));
  });
});

describe('raising a target', () => {
  it('tops up the months already funded from Ready to Assign, the soonest first', () => {
    const budget = build({ transactions: [income(47_000, '2027-01-01')] });
    expect(plan({ budget, changes: [fun(12_000)] })).toEqual({
      moves: assign('fun', { [JAN]: 2000, [FEB]: 2000, [MAR]: 1000 }),
      short: 1000,
    });
  });

  it('leaves months that weren’t fully funded for auto budget', () => {
    const budget = build({
      assignments: assign('fun', { [JAN]: 4000, [FEB]: 10_000 }),
      transactions: [income(90_000, '2027-01-01')],
    });
    expect(plan({ budget, changes: [fun(12_000)] })).toEqual({ moves: assign('fun', { [FEB]: 2000 }), short: 0 });
  });

  it('leaves later months with nothing assigned alone', () => {
    const budget = build({
      targets: [{ categoryId: 'fun', month: '2026-09', amount: 0 }],
      assignments: assign('bills', { [MAR]: 100 }),
    });
    expect(plan({ budget, changes: [fun(500)] }).moves).toEqual(assign('fun', { [JAN]: 500 }));
  });

  it('is paid for by what lowering another frees', () => {
    const budget = build({
      targets: [
        { categoryId: 'fun', month: '2026-09', amount: 10_000 },
        { categoryId: 'bills', month: '2026-09', amount: 5000 },
      ],
      assignments: [...assign('fun', { [JAN]: 10_000 }), ...assign('bills', { [JAN]: 5000 })],
      transactions: [income(15_000, '2027-01-01')],
    });
    expect(plan({ budget, changes: [fun(12_000), { categoryId: 'bills', amount: 4000 }] })).toEqual({
      moves: [...assign('bills', { [JAN]: -1000 }), ...assign('fun', { [JAN]: 1000 })],
      short: 1000,
    });
  });

  it('says how much is short, and takes it from the furthest month only when asked', () => {
    expect(plan({ changes: [fun(12_000)] })).toEqual({ moves: [], short: 6000 });
    expect(plan({ changes: [fun(12_000)], canTakeFromLater: true })).toEqual({
      moves: [...assign('bills', { [MAR]: -4000 }), ...assign('fun', { [JAN]: 2000, [FEB]: 2000 })],
      short: 2000,
    });
  });

  it('leaves what later months have already spent', () => {
    const budget = build({
      assignments: [...assign('fun', { [JAN]: 10_000 }), ...assign('bills', { [MAR]: 7000 })],
      transactions: [income(17_000, '2027-01-01'), { date: '2027-03-05', amount: -6000, categoryId: 'bills' }],
    });
    expect(plan({ budget, changes: [fun(12_000)], canTakeFromLater: true })).toEqual({
      moves: [...assign('bills', { [MAR]: -1000 }), ...assign('fun', { [JAN]: 1000 })],
      short: 1000,
    });
  });

  it('works back from the last month, and from the bottom of the budget up', () => {
    const budget = build({
      ids: ['bills', 'fun', 'gifts'],
      assignments: [
        ...assign('fun', { [JAN]: 10_000 }),
        ...assign('bills', { [FEB]: 5000, [MAR]: 1000 }),
        ...assign('gifts', { [MAR]: 500 }),
      ],
      transactions: [income(16_500, '2027-01-01')],
    });
    expect(plan({ budget, changes: [fun(12_000)], canTakeFromLater: true })).toEqual({
      moves: [
        ...assign('gifts', { [MAR]: -500 }),
        ...assign('bills', { [MAR]: -1000 }),
        ...assign('bills', { [FEB]: -500 }),
        ...assign('fun', { [JAN]: 2000 }),
      ],
      short: 0,
    });
  });
});

describe('the budget once a plan is carried out', () => {
  it('meets the new target in every month that met the old one, without overspending Ready to Assign', () => {
    const budget = build({ transactions: [income(48_000, '2027-01-01')] });
    const { moves } = plan({ budget, changes: [fun(12_000)] });
    const target = { categoryId: 'fun', month: JAN, amount: 12_000 };
    const after = { ...budget, targets: [...budget.targets, target], assignments: [...budget.assignments, ...moves] };
    for (const month of [JAN, FEB, MAR]) {
      expect(readLine(after, month)).toMatchObject({ target: 12_000, targetFunded: 12_000 });
      expect(computeBudget({ input: after, month, current: JAN }).readyToAssign).toBeGreaterThanOrEqual(0);
    }
  });

  it('forgets what was given up of this month’s target, as setting a target does', () => {
    const budget = build({
      assignments: assign('fun', { [JAN]: 7000 }),
      givenUp: [
        { categoryId: 'fun', month: JAN, amount: 3000 },
        { categoryId: 'fun', month: FEB, amount: 1000 },
        { categoryId: 'bills', month: JAN, amount: 1000 },
      ],
      transactions: [income(90_000, '2027-01-01')],
    });
    expect(plan({ budget, changes: [fun(12_000)] }).moves).toEqual(assign('fun', { [JAN]: 5000 }));
  });
});

const summarise = (changes: TargetChange[], budget = build()) => summariseTargetChanges({ budget, changes, today: TODAY });

describe('summariseTargetChanges', () => {
  it('adds up what goes back and what is added by month', () => {
    expect(summarise([fun(6000)])).toEqual({
      months: [JAN, FEB, MAR].map((month) => ({ month, takenBack: 4000, added: 0 })),
      short: 0,
      fromLater: [],
    });
  });

  it('offers what later months could give when it’s short', () => {
    expect(summarise([fun(12_000)])).toEqual({ months: [], short: 6000, fromLater: [{ month: MAR, amount: 4000 }] });
  });

  it('has nothing to say about no changes', () => {
    expect(summarise([], build({ assignments: [] }))).toEqual({ months: [], short: 0, fromLater: [] });
  });
});
