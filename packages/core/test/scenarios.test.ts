import { describe, expect, it } from 'vitest';
import {
  applyScenario,
  EMPTY_OVERLAY,
  forecast,
  INCOME_CATEGORY_ID,
  removePayment,
  removeScenarioTarget,
  restoreSchedule,
  savePayment,
  scenarioMonth,
  scenarioOverlaySchema,
  scenarioTargetIn,
  setScenarioSnooze,
  setScenarioTarget,
  stopSchedule,
  targetIn,
  type BudgetInput,
  type Category,
  type RecurringTransaction,
  type ScenarioOverlay,
  type ScenarioPayment,
  type ScenarioTarget,
} from '../src/index.ts';

const TODAY = '2026-12-17';
const schedule = (fields: Partial<RecurringTransaction> & { id: string }): RecurringTransaction => ({
  name: fields.id,
  nextDate: null,
  frequency: 'monthly',
  categoryId: null,
  query: '',
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  isSalary: false,
  ...fields,
});
const category = (id: string, sortOrder: number, hidden = false): Category => ({
  id,
  groupId: 'g1',
  name: id,
  sortOrder,
  hidden,
  potId: 'pot',
});
const pay = schedule({ id: 'Pay', isSalary: true, amount: 300000, anchorDate: '2026-11-25', categoryId: INCOME_CATEGORY_ID });
const rent = schedule({ id: 'Rent', categoryId: 'rent', amount: -100000, anchorDate: '2026-12-01' });
const recurring = [
  pay,
  rent,
  schedule({ id: 'Loan', amount: -5000, anchorDate: '2026-12-05' }),
  schedule({ id: 'Vague', categoryId: 'rent', anchorDate: '2026-12-20' }),
];
const budget: BudgetInput = {
  groups: [{ id: 'g1', name: 'Everything', sortOrder: 1, potId: null }],
  categories: [category('rent', 1), category('food', 2), category('car', 3), category('old', 4, true)],
  targets: [
    { categoryId: 'food', month: '2026-12', amount: 40000 },
    { categoryId: 'food', month: '2027-06', amount: 50000 },
    { categoryId: 'car', month: '2026-12', amount: 60000, kind: 'yearly', dueDate: '2027-11-15', unit: 'year', mode: 'add' },
    { categoryId: 'old', month: '2026-12', amount: 1000 },
  ],
  snoozes: [{ categoryId: 'food', month: '2027-03' }],
  assignments: [],
  transactions: [{ date: '2026-12-01', amount: 200000, categoryId: INCOME_CATEGORY_ID }],
};
const base = { budget, recurring };
const input = { ...base, matches: [{ recurringId: 'Rent', date: '2026-12-01' }] };
const target = (fields: Partial<ScenarioTarget>): ScenarioTarget => ({
  categoryId: 'food',
  month: '2027-02',
  until: null,
  amount: 45000,
  kind: 'monthly',
  mode: 'refill',
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
  ...fields,
});
const payment = (fields: Partial<ScenarioPayment>): ScenarioPayment => ({
  id: 'p1',
  name: 'Extra',
  amount: -4000,
  frequency: 'monthly',
  date: '2027-02-10',
  until: null,
  categoryId: 'food',
  isSalary: false,
  fromTarget: false,
  recurringId: null,
  ...fields,
});
const overlay = (fields: Partial<ScenarioOverlay>): ScenarioOverlay => ({ ...EMPTY_OVERLAY, ...fields });
const months = (layer: ScenarioOverlay, ...wanted: string[]) => wanted.map((month) => scenarioMonth(base, layer, month, TODAY));
const needs = (layer: ScenarioOverlay, id: string, ...wanted: string[]) => months(layer, ...wanted).map((each) => each.cells.get(id)!.need);

describe('applying a scenario', () => {
  it('changes nothing in the budget it is laid over', () => {
    const before = structuredClone(input);
    applyScenario(
      input,
      overlay({ targets: [target({})], payments: [payment({})], stopped: [{ recurringId: 'Rent', from: TODAY }] }),
      TODAY,
    );
    expect(input).toEqual(before);
    expect(applyScenario(input, EMPTY_OVERLAY, TODAY)).toEqual(input);
  });

  it('sets a target from a month on, over ones the budget sets later, until the scenario’s next', () => {
    const { targets } = applyScenario(input, overlay({ targets: [target({ month: '2027-08', amount: 1 }), target({})] }), TODAY).budget;
    const amounts = ['2027-01', '2027-02', '2027-07', '2027-08'].map((month) => targetIn(targets, 'food', month)?.amount);
    expect(amounts).toEqual([40000, 45000, 45000, 1]);
    expect(targetIn(targets, 'car', '2027-08')?.amount).toBe(60000);
  });

  it('sets a target for a while, then goes back to what it was', () => {
    const inForce = (layer: ScenarioTarget, ...wanted: string[]) => {
      const { targets } = applyScenario(input, overlay({ targets: [layer] }), TODAY).budget;
      return wanted.map((month) => targetIn(targets, layer.categoryId, month)?.amount);
    };
    expect(inForce(target({ until: '2027-02' }), '2027-02', '2027-03', '2027-06')).toEqual([45000, 40000, 50000]);
    // The budget's own next one starts right after.
    expect(inForce(target({ until: '2027-05' }), '2027-05', '2027-06')).toEqual([45000, 50000]);
    expect(inForce(target({ categoryId: 'rent', until: '2027-02' }), '2027-01', '2027-02', '2027-03')).toEqual([undefined, 45000, null]);
  });

  it('snoozes targets and wakes them', () => {
    const { snoozes } = applyScenario(
      input,
      overlay({
        snoozes: [
          { categoryId: 'food', month: '2027-03', snoozed: false },
          { categoryId: 'food', month: '2027-04', snoozed: true },
        ],
      }),
      TODAY,
    ).budget;
    expect(snoozes).toMatchObject([{ categoryId: 'food', month: '2027-04' }]);
    expect(applyScenario({ ...input, budget: { ...budget, snoozes: undefined } }, EMPTY_OVERLAY, TODAY).budget.snoozes).toEqual([]);
  });

  it('gives a payment on top of a target a category to itself, so the target is still spent', () => {
    const run = (layer: ScenarioOverlay) => {
      const applied = applyScenario(input, layer, TODAY);
      return forecast({ ...applied, today: TODAY, months: 3, opening: 200000 }).events.filter((event) => event.date.startsWith('2027-02'));
    };
    const usual = run(EMPTY_OVERLAY);
    const more = run(overlay({ payments: [payment({}), payment({ id: 'p2', name: 'Sofa', amount: -9000, frequency: 'once' })] }));
    expect(more.map((event) => event.name).sort()).toEqual([...usual.map((event) => event.name), 'Extra', 'Sofa'].sort());
    expect(more.find((event) => event.name === 'food')?.amount).toBe(-40000);
    expect(more.every((event) => event.short === 0)).toBe(true);
  });

  it('leaves a payment in its category without a target to be on top of', () => {
    const placed = (fields: Partial<ScenarioPayment>) =>
      applyScenario(input, overlay({ payments: [payment(fields)] }), TODAY).recurring.at(-1)?.categoryId;
    expect(placed({})).toBe('scenario:p1');
    expect(placed({ categoryId: 'rent' })).toBe('rent');
    // What a longer target saves for is paid with it; a short one only when it stands in for a schedule.
    expect(placed({ categoryId: 'car' })).toBe('scenario:p1');
    expect(placed({ categoryId: 'car', fromTarget: true })).toBe('car');
    expect(placed({ fromTarget: true })).toBe('scenario:p1');
    expect(placed({ recurringId: 'Rent' })).toBe('food');
    // The target starts after the payment does.
    expect(placed({ date: '2026-10-01' })).toBe('scenario:p1');
    // Its category has gone.
    expect(placed({ categoryId: 'deleted' })).toBeNull();
    expect(placed({ categoryId: null })).toBeNull();
    expect(placed({ categoryId: INCOME_CATEGORY_ID, amount: 5 })).toBe(INCOME_CATEGORY_ID);
  });

  it('swaps a schedule for another from a month on, without paying either twice', () => {
    const swapped = savePayment(
      EMPTY_OVERLAY,
      payment({ id: 'r', name: 'Rent', amount: -120000, date: '2027-02-01', categoryId: 'rent', recurringId: 'Rent' }),
      rent,
      '2027-02',
    );
    const applied = applyScenario(input, swapped, TODAY);
    const { events } = forecast({ ...applied, today: TODAY, months: 3, opening: 200000 });
    expect(events.filter((event) => event.name === 'Rent').map((event) => [event.date, event.amount])).toEqual([
      ['2027-01-01', -100000],
      ['2027-02-01', -120000],
      ['2027-03-01', -120000],
    ]);
    // What paid the schedule counts for what stands in for it.
    expect(applied.matches).toContainEqual({ recurringId: 'scenario:r', date: '2026-12-01' });
  });

  it('never expects a payment from before today, but still does one of the budget’s that is late', () => {
    const layer = overlay({
      payments: [payment({ date: '2026-12-10', until: '2027-01-31' })],
      stopped: [{ recurringId: 'Loan', from: '2026-12-01' }],
    });
    const { events } = forecast({ ...applyScenario(input, layer, TODAY), today: TODAY, months: 3, opening: 200000 });
    const dates = (name: string) => events.filter((event) => event.name === name).map((event) => event.date);
    expect(dates('Extra')).toEqual(['2027-01-10']);
    expect(dates('Loan')).toEqual([TODAY]);
  });
});

describe('what a month needs', () => {
  it('adds up targets and payments, whichever is more, hidden categories included', () => {
    const [january] = months(EMPTY_OVERLAY, '2027-01');
    expect(january).toMatchObject({ month: '2027-01', income: 300000, other: 5000 });
    expect(january?.cells.get('rent')).toMatchObject({ target: null, payments: 100000, need: 100000 });
    expect(january?.cells.get('food')).toMatchObject({ target: 40000, payments: 0, need: 40000 });
    expect(january?.cells.get('car')).toMatchObject({ target: 5000, need: 5000 });
    expect(january?.cells.get('old')).toMatchObject({ target: 1000, need: 1000 });
    expect(january?.needed).toBe(151000);
    expect(needs(EMPTY_OVERLAY, 'food', '2027-03', '2027-06')).toEqual([0, 50000]);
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
    expect(january?.needed).toBe(151000);
    expect(february?.cells.get('food')).toMatchObject({ target: 40000, payments: 4000, need: 44000 });
    expect(february?.cells.get('rent')?.need).toBe(100100);
    expect(february?.cells.get('old')).toMatchObject({ target: 1000, payments: 300, need: 1300 });
    expect(february?.other).toBe(5000);
    expect(february?.needed).toBe(155400);
  });
});

describe('changing a scenario', () => {
  it('sets, finds and takes back targets', () => {
    const february = target({});
    const april = target({ month: '2027-04', until: '2027-04', amount: 1 });
    const layer = setScenarioTarget(setScenarioTarget(EMPTY_OVERLAY, april), february);
    expect(layer.targets).toEqual([february, april]);
    expect(scenarioTargetIn(layer, 'food', '2027-01')).toBeNull();
    expect(['2027-03', '2027-04', '2027-05'].map((month) => scenarioTargetIn(layer, 'food', month))).toEqual([february, april, february]);
    expect(setScenarioTarget(layer, target({ amount: 2 })).targets.map((each) => each.amount)).toEqual([2, 1]);
    expect(setScenarioTarget(layer, target({ categoryId: 'car' })).targets).toHaveLength(3);
    expect(removeScenarioTarget(layer, february).targets).toEqual([april]);
  });

  it('keeps a snooze only while it differs from the budget', () => {
    const woken = setScenarioSnooze(EMPTY_OVERLAY, budget, 'food', '2027-03', false);
    expect(woken.snoozes).toEqual([{ categoryId: 'food', month: '2027-03', snoozed: false }]);
    const both = setScenarioSnooze(woken, budget, 'food', '2027-04', true);
    expect(both.snoozes).toHaveLength(2);
    expect(setScenarioSnooze(both, budget, 'food', '2027-03', true).snoozes).toEqual([
      { categoryId: 'food', month: '2027-04', snoozed: true },
    ]);
  });

  it('stops schedules and puts them back', () => {
    const from = (layer: ScenarioOverlay) => layer.stopped.map((stop) => stop.from);
    expect(from(stopSchedule(EMPTY_OVERLAY, rent, '2027-03'))).toEqual(['2027-03-01']);
    expect(from(stopSchedule(EMPTY_OVERLAY, rent, null))).toEqual(['2000-01-01']);
    expect(from(stopSchedule(EMPTY_OVERLAY, { id: 'x', frequency: 'once' }, '2027-03'))).toEqual(['2000-01-01']);
    const other = payment({ id: 'other' });
    const changed = savePayment(overlay({ payments: [other] }), payment({ recurringId: 'Rent' }), rent, '2027-02');
    expect(stopSchedule(changed, rent, '2027-05')).toEqual({
      ...EMPTY_OVERLAY,
      payments: [other],
      stopped: [{ recurringId: 'Rent', from: '2027-05-01' }],
    });
    expect(restoreSchedule(changed, 'Rent')).toEqual(overlay({ payments: [other] }));
  });

  it('adds, changes and removes payments', () => {
    const one = payment({});
    const two = payment({ id: 'p2' });
    const both = savePayment(savePayment(EMPTY_OVERLAY, one, null, null), two, null, null);
    const more = { ...one, amount: -1 };
    expect(savePayment(both, more, null, null).payments).toEqual([more, two]);
    expect(removePayment(both, 'p1').payments).toEqual([two]);
  });

  it('stops a schedule where its stand-in takes over', () => {
    const from = (replaces: RecurringTransaction, date: string, month: string | null) =>
      savePayment(EMPTY_OVERLAY, payment({ date, recurringId: replaces.id }), replaces, month).stopped[0]?.from;
    // A raise in April leaves March's pay alone, though it's on another day.
    expect(from(pay, '2027-04-28', null)).toBe('2027-04-01');
    // March's rent put off until April isn't paid in March too.
    expect(from(rent, '2027-04-03', '2027-03')).toBe('2027-03-01');
    expect(from(rent, '2027-04-03', '2027-05')).toBe('2027-04-01');
    const weekly = schedule({ id: 'w', frequency: 'weekly', anchorDate: '2027-01-01' });
    expect(from(weekly, '2027-04-14', null)).toBe('2027-04-11');
    expect(from(schedule({ id: 'o', frequency: 'once', anchorDate: '2027-01-01' }), '2027-04-14', null)).toBe('2000-01-01');
  });
});

describe('the scenario schema', () => {
  it('fills in what is left out, and refuses a payment of nothing or one that ends before it starts', () => {
    const parse = (fields: Record<string, unknown>) =>
      scenarioOverlaySchema.safeParse({
        ...EMPTY_OVERLAY,
        payments: [{ id: 'a', name: 'A', amount: -1, frequency: 'monthly', date: '2027-02-01', ...fields }],
      });
    expect(parse({}).data?.payments[0]).toMatchObject({
      until: null,
      categoryId: null,
      isSalary: false,
      fromTarget: false,
      recurringId: null,
    });
    expect(parse({ until: '2027-02-01' }).success).toBe(true);
    expect(parse({ amount: 0 }).success).toBe(false);
    expect(parse({ until: '2027-01-31' }).success).toBe(false);
  });
});
