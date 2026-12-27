import { describe, expect, it } from 'vitest';
import { inTextOrder } from '#src/collections.ts';
import {
  applyScenario,
  type BudgetInput,
  type CategoryTarget,
  EMPTY_OVERLAY,
  forecast,
  INCOME_CATEGORY_ID,
  type RecurringTransaction,
  restoreSchedule,
  savePayment,
  scenarioMonth,
  type ScenarioOverlay,
  type ScenarioPayment,
  type ScenarioTarget,
  scenarioTargetIn,
  setScenarioSnooze,
  stopSchedule,
  targetIn,
} from '#src/index.ts';
import { simpleBudget, simpleSchedule, today } from '#test/support/fixtures.ts';
import { budget, overlay, pay, payment, rent, schedule, target } from '#test/support/scenarios.ts';

const TODAY = '2026-12-17';

const recurring = [
  pay,
  rent,
  schedule({ id: 'Loan', amount: -5000, anchorDate: '2026-12-05' }),
  schedule({ id: 'Vague', categoryId: 'rent', anchorDate: '2026-12-20' }),
];

const base = { budget, recurring };

const input = { ...base, matches: [{ recurringId: 'Rent', date: '2026-12-01' }] };

const months = (layer: ScenarioOverlay, ...wanted: string[]) =>
  wanted.map((month) => scenarioMonth({ base, overlay: layer, month, today: TODAY }));

const run = (layer: ScenarioOverlay) => {
  const applied = applyScenario({ input, overlay: layer, today: TODAY });
  return forecast({ ...applied, today: TODAY, months: 3, opening: 200_000 }).events.filter(
    (event) => event.date.startsWith('2027-02'),
  );
};

const placed = (fields: Partial<ScenarioPayment>) =>
  applyScenario({
    input,
    overlay: overlay({ payments: [payment(fields)] }),
    today: TODAY,
  }).recurring.at(-1)?.categoryId;

const inForce = (layer: ScenarioTarget, ...wanted: string[]) => {
  const { targets } = applyScenario({
    input,
    overlay: overlay({ targets: [layer] }),
    today: TODAY,
  }).budget;
  return wanted.map((month) => targetIn({ targets, categoryId: layer.categoryId, month })?.amount);
};

describe('applying a scenario', () => {
  it('changes nothing in the budget it is laid over', () => {
    const before = structuredClone(input);
    applyScenario({
      input,
      overlay: overlay({
        targets: [target({})],
        payments: [payment({})],
        stopped: [{ recurringId: 'Rent', from: TODAY }],
      }),
      today: TODAY,
    });
    expect(input).toEqual(before);
    expect(applyScenario({ input, overlay: EMPTY_OVERLAY, today: TODAY })).toEqual(input);
  });

  it('sets a target from a month on, over ones the budget sets later, until the scenario’s next', () => {
    const { targets } = applyScenario({
      input,
      overlay: overlay({ targets: [target({ month: '2027-08', amount: 1 }), target({})] }),
      today: TODAY,
    }).budget;
    const amounts = ['2027-01', '2027-02', '2027-07', '2027-08'].map(
      (month) => targetIn({ targets, categoryId: 'food', month })?.amount,
    );
    expect(amounts).toEqual([40_000, 45_000, 45_000, 1]);
    expect(targetIn({ targets, categoryId: 'car', month: '2027-08' })?.amount).toBe(60_000);
  });

  it('sets a target for a while, then goes back to what it was', () => {
    expect(inForce(target({ until: '2027-02' }), '2027-02', '2027-03', '2027-06')).toEqual([
      45_000, 40_000, 50_000,
    ]);

    expect(inForce(target({ until: '2027-05' }), '2027-05', '2027-06')).toEqual([45_000, 50_000]);
    expect(
      inForce(target({ categoryId: 'rent', until: '2027-02' }), '2027-01', '2027-02', '2027-03'),
    ).toEqual([undefined, 45_000, null]);
  });

  it('snoozes targets and wakes them', () => {
    const { snoozes } = applyScenario({
      input,
      overlay: overlay({
        snoozes: [
          { categoryId: 'food', month: '2027-03', snoozed: false },
          { categoryId: 'food', month: '2027-04', snoozed: true },
        ],
      }),
      today: TODAY,
    }).budget;
    expect(snoozes).toMatchObject([{ categoryId: 'food', month: '2027-04' }]);
    const { groups, categories, assignments, targets, transactions } = budget;
    const unsnoozed: BudgetInput = { groups, categories, assignments, targets, transactions };
    const untouched = applyScenario({
      input: { ...input, budget: unsnoozed },
      overlay: EMPTY_OVERLAY,
      today: TODAY,
    });
    expect(untouched.budget.snoozes).toEqual([]);
  });

  it('gives a payment on top of a target a category to itself, so the target is still spent', () => {
    const usual = run(EMPTY_OVERLAY);
    const more = run(
      overlay({
        payments: [
          payment({}),
          payment({ id: 'p2', name: 'Sofa', amount: -9000, frequency: 'once' }),
        ],
      }),
    );
    expect(more.map((event) => event.name).toSorted(inTextOrder)).toEqual(
      [...usual.map((event) => event.name), 'Extra', 'Sofa'].toSorted(inTextOrder),
    );
    expect(more.find((event) => event.name === 'food')?.amount).toBe(-40_000);
    expect(more.every((event) => event.short === 0)).toBe(true);
  });

  it('leaves a payment in its category without a target to be on top of', () => {
    expect(placed({})).toBe('scenario:p1');
    expect(placed({ categoryId: 'rent' })).toBe('rent');

    expect(placed({ categoryId: 'car' })).toBe('scenario:p1');
    expect(placed({ categoryId: 'car', fromTarget: true })).toBe('car');
    expect(placed({ fromTarget: true })).toBe('scenario:p1');
    expect(placed({ recurringId: 'Rent' })).toBe('food');

    expect(placed({ date: '2026-10-01' })).toBe('scenario:p1');

    expect(placed({ categoryId: 'deleted' })).toBeNull();
    expect(placed({ categoryId: null })).toBeNull();
    expect(placed({ categoryId: INCOME_CATEGORY_ID, amount: 5 })).toBe(INCOME_CATEGORY_ID);
  });

  it('swaps a schedule for another from a month on, without paying either twice', () => {
    const swapped = savePayment({
      overlay: EMPTY_OVERLAY,
      payment: payment({
        id: 'r',
        name: 'Rent',
        amount: -120_000,
        date: '2027-02-01',
        categoryId: 'rent',
        recurringId: 'Rent',
      }),
      replaces: rent,
      month: '2027-02',
    });
    const applied = applyScenario({ input, overlay: swapped, today: TODAY });
    const { events } = forecast({ ...applied, today: TODAY, months: 3, opening: 200_000 });
    expect(
      events.filter((event) => event.name === 'Rent').map((event) => [event.date, event.amount]),
    ).toEqual([
      ['2027-01-01', -100_000],
      ['2027-02-01', -120_000],
      ['2027-03-01', -120_000],
    ]);

    expect(applied.matches).toContainEqual({ recurringId: 'scenario:r', date: '2026-12-01' });
  });

  it('never expects a payment from before today, but still does one of the budget’s that is late', () => {
    const layer = overlay({
      payments: [payment({ date: '2026-12-10', until: '2027-01-31' })],
      stopped: [{ recurringId: 'Loan', from: '2026-12-01' }],
    });
    const { events } = forecast({
      ...applyScenario({ input, overlay: layer, today: TODAY }),
      today: TODAY,
      months: 3,
      opening: 200_000,
    });
    const dates = (name: string) =>
      events.filter((event) => event.name === name).map((event) => event.date);
    expect(dates('Extra')).toEqual(['2027-01-10']);
    expect(dates('Loan')).toEqual([TODAY]);
  });
});

describe('what a month needs', () => {
  it('adds up targets and payments, whichever is more, hidden categories included', () => {
    const [january] = months(EMPTY_OVERLAY, '2027-01');
    expect(january).toMatchObject({ month: '2027-01', income: 300_000, other: 5000 });
    expect(january?.cells.get('rent')).toMatchObject({
      target: null,
      payments: 100_000,
      need: 100_000,
    });
    expect(january?.cells.get('food')).toMatchObject({ target: 40_000, payments: 0, need: 40_000 });
    expect(january?.cells.get('car')).toMatchObject({ target: 5000, need: 5000 });
    expect(january?.cells.get('old')).toMatchObject({ target: 1000, need: 1000 });
    expect(january?.needed).toBe(151_000);
    expect(
      months(EMPTY_OVERLAY, '2027-03', '2027-06').map(({ cells }) => cells.get('food')!.need),
    ).toEqual([0, 50_000]);
  });

  it('puts what is on top of a target with its category', () => {
    const layer = overlay({
      payments: [
        payment({}),
        payment({ id: 'p2', categoryId: 'old', amount: -300 }),
        payment({ id: 'p3', categoryId: 'rent', amount: -100 }),
      ],
    });
    const [january, february] = months(layer, '2027-01', '2027-02');
    expect(january?.needed).toBe(151_000);
    expect(february?.cells.get('food')).toMatchObject({
      target: 40_000,
      payments: 4000,
      need: 44_000,
    });
    expect(february?.cells.get('rent')?.need).toBe(100_100);
    expect(february?.cells.get('old')).toMatchObject({ target: 1000, payments: 300, need: 1300 });
    expect(february?.other).toBe(5000);
    expect(february?.needed).toBe(155_400);
  });
});

describe('scenarios', () => {
  const targets: CategoryTarget[] = [
    { categoryId: 'bills', month: '2026-12', amount: 100 },
    { categoryId: 'bills', month: '2027-03', amount: 300 },
    { categoryId: 'fun', month: '2027-01', amount: 900 },
  ];
  const laid = (overlay: Partial<ScenarioOverlay>) =>
    applyScenario({
      input: { budget: simpleBudget({ targets }), recurring: [], matches: [] },
      overlay: { ...EMPTY_OVERLAY, ...overlay },
      today,
    }).budget.targets;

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
        .toSorted(inTextOrder);
    expect(amounts('2027-01')).toEqual([
      '2026-12 100',
      '2027-01 200',
      '2027-02 100',
      '2027-03 300',
    ]);

    expect(amounts('2027-02')).toEqual(['2026-12 100', '2027-01 200', '2027-03 300']);
    expect(amounts(null)).toEqual(['2026-12 100', '2027-01 200']);
    const all = laid({ targets: [{ categoryId: 'bills', until: '2027-02', ...own }] });
    expect(all.filter(({ categoryId }) => categoryId === 'fun')).toEqual([targets[2]]);
  });

  it('stops, replaces and restores each schedule by itself', () => {
    const other = { recurringId: 'other', from: '2027-01-01' };
    const once = stopSchedule({
      overlay: { ...EMPTY_OVERLAY, stopped: [other] },
      schedule: { id: 'gym', frequency: 'monthly' },
      month: '2027-02',
    });
    const again = stopSchedule({
      overlay: once,
      schedule: { id: 'gym', frequency: 'monthly' },
      month: '2027-03',
    });
    expect(again.stopped).toEqual([other, { recurringId: 'gym', from: '2027-03-01' }]);
    const replaced = savePayment({
      overlay: again,
      payment: oneOffPayment({ recurringId: 'gym', date: '2027-04-10' }),
      replaces: simpleSchedule('gym'),
      month: '2027-04',
    });
    expect(replaced.stopped).toEqual([other, { recurringId: 'gym', from: '2027-04-01' }]);
    expect(restoreSchedule(replaced, 'gym')).toMatchObject({ stopped: [other], payments: [] });
  });

  it('counts only the schedule’s own payments as paying what stands in for it', () => {
    const matches = [
      { recurringId: 'gym', date: '2026-12-01' },
      { recurringId: 'rent', date: '2026-12-02' },
      { recurringId: null, date: '2026-12-03' },
    ];
    const overlay = {
      ...EMPTY_OVERLAY,
      payments: [oneOffPayment({ recurringId: 'gym' }), oneOffPayment({ id: 'q' })],
    };
    expect(
      applyScenario({ input: { budget: simpleBudget(), recurring: [], matches }, overlay, today })
        .matches,
    ).toEqual([...matches, { recurringId: 'scenario:p', date: '2026-12-01' }]);
  });
});

const oneOffPayment = (fields: Partial<ScenarioPayment>): ScenarioPayment => ({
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

describe('scenarios, category by category', () => {
  const own = {
    kind: 'monthly',
    mode: 'refill',
    dueDate: null,
    repeat: true,
    every: 1,
    unit: 'month',
  } as const;

  it('replaces the budget’s own targets from its month to its last, and not another category’s there', () => {
    const targets = [
      { categoryId: 'bills', month: '2027-02', amount: 200 },
      { categoryId: 'fun', month: '2027-04', amount: 400 },
    ];
    const overlay = {
      ...EMPTY_OVERLAY,
      targets: [{ categoryId: 'bills', month: '2027-01', until: '2027-03', amount: 900, ...own }],
    };
    const laid = applyScenario({
      input: { budget: simpleBudget({ targets }), recurring: [], matches: [] },
      overlay,
      today,
    }).budget.targets;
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
    const overlay = {
      ...EMPTY_OVERLAY,
      snoozes: [{ categoryId: 'fun', month: '2027-01', snoozed: false }],
    };
    const applied = applyScenario({
      input: { budget: simpleBudget({ snoozes }), recurring: [], matches: [] },
      overlay,
      today,
    });
    expect(applied.budget.snoozes).toEqual(snoozes.slice(1));
    const both = setScenarioSnooze({
      overlay,
      budget: simpleBudget({ snoozes }),
      categoryId: 'bills',
      month: '2027-01',
      snoozed: false,
    });
    expect(both.snoozes).toEqual([
      ...overlay.snoozes,
      { categoryId: 'bills', month: '2027-01', snoozed: false },
    ]);
    expect(
      scenarioTargetIn({
        overlay: {
          ...EMPTY_OVERLAY,
          targets: [{ categoryId: 'fun', month: '2027-01', until: null, amount: 1, ...own }],
        },
        categoryId: 'bills',
        month: '2027-01',
      }),
    ).toBeNull();
  });

  it('gives only payments out a category of their own beside its target', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 500 }];
    const base = {
      budget: simpleBudget({ targets }),
      recurring: [] as RecurringTransaction[],
      matches: [],
    };
    const categoryOf = (fields: Partial<ScenarioPayment>) =>
      applyScenario({
        input: base,
        overlay: { ...EMPTY_OVERLAY, payments: [oneOffPayment(fields)] },
        today,
      }).recurring[0]?.categoryId;
    expect(categoryOf({})).toBe('scenario:p');
    expect(categoryOf({ amount: 1000 })).toBe('fun');
    expect(categoryOf({ categoryId: 'gone' })).toBeNull();
    expect(categoryOf({ categoryId: INCOME_CATEGORY_ID, amount: 1000 })).toBe(INCOME_CATEGORY_ID);
  });

  it('asks only for a longer target’s share, whatever is paid from it', () => {
    const targets: CategoryTarget[] = [
      {
        categoryId: 'fun',
        month: '2026-12',
        amount: 12_000,
        kind: 'yearly',
        mode: 'add',
        dueDate: '2027-11-15',
        unit: 'year',
      },
    ];
    const recurring = [
      simpleSchedule('Bill', { categoryId: 'fun', amount: -9000, anchorDate: '2026-12-10' }),
    ];
    const cell = scenarioMonth({
      base: { budget: simpleBudget({ targets }), recurring },
      overlay: EMPTY_OVERLAY,
      month: '2026-12',
      today,
    }).cells.get('fun');
    expect(cell).toMatchObject({ target: 1000, payments: 9000, need: 1000 });
  });

  it('stops a four-weekly schedule from the start of the month its replacement comes in', () => {
    const saved = savePayment({
      overlay: EMPTY_OVERLAY,
      payment: oneOffPayment({ recurringId: 'gym' }),
      replaces: simpleSchedule('gym', { frequency: 'every 4 weeks' }),
      month: null,
    });
    expect(saved.stopped).toEqual([{ recurringId: 'gym', from: '2027-01-01' }]);
  });
});

describe('a scenario’s target from the month the budget’s own starts', () => {
  it('takes its place', () => {
    const { budget: laid } = applyScenario({
      input: { budget, recurring: [], matches: [] },
      overlay: overlay({ targets: [target({ month: '2026-12', amount: 45_000 })] }),
      today: '2026-12-15',
    });
    expect(
      laid.targets.filter((each) => each.categoryId === 'food' && each.month === '2026-12'),
    ).toMatchObject([{ amount: 45_000 }]);
  });
});
