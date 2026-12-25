import {
  type ScenarioOverlay,
  scenarioMonth,
  applyScenario,
  forecast,
  type ScenarioPayment,
  type ScenarioTarget,
  targetIn,
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  savePayment,
  type BudgetInput,
} from '../index.ts';
import { describe, it, expect } from 'vitest';
import { inTextOrder } from '../collections.ts';
import { schedule, pay, rent, budget, target, payment, overlay } from '../test/scenarios.ts';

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
  return forecast({ ...applied, today: TODAY, months: 3, opening: 200_000 }).events.filter((event) => event.date.startsWith('2027-02'));
};

const placed = (fields: Partial<ScenarioPayment>) =>
  applyScenario({ input, overlay: overlay({ payments: [payment(fields)] }), today: TODAY }).recurring.at(-1)?.categoryId;

const inForce = (layer: ScenarioTarget, ...wanted: string[]) => {
  const { targets } = applyScenario({ input, overlay: overlay({ targets: [layer] }), today: TODAY }).budget;
  return wanted.map((month) => targetIn({ targets, categoryId: layer.categoryId, month })?.amount);
};

describe('applying a scenario', () => {
  it('changes nothing in the budget it is laid over', () => {
    const before = structuredClone(input);
    applyScenario({
      input,
      overlay: overlay({ targets: [target({})], payments: [payment({})], stopped: [{ recurringId: 'Rent', from: TODAY }] }),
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
    const amounts = ['2027-01', '2027-02', '2027-07', '2027-08'].map((month) => targetIn({ targets, categoryId: 'food', month })?.amount);
    expect(amounts).toEqual([40_000, 45_000, 45_000, 1]);
    expect(targetIn({ targets, categoryId: 'car', month: '2027-08' })?.amount).toBe(60_000);
  });

  it('sets a target for a while, then goes back to what it was', () => {
    expect(inForce(target({ until: '2027-02' }), '2027-02', '2027-03', '2027-06')).toEqual([45_000, 40_000, 50_000]);

    expect(inForce(target({ until: '2027-05' }), '2027-05', '2027-06')).toEqual([45_000, 50_000]);
    expect(inForce(target({ categoryId: 'rent', until: '2027-02' }), '2027-01', '2027-02', '2027-03')).toEqual([undefined, 45_000, null]);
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
    const untouched = applyScenario({ input: { ...input, budget: unsnoozed }, overlay: EMPTY_OVERLAY, today: TODAY });
    expect(untouched.budget.snoozes).toEqual([]);
  });

  it('gives a payment on top of a target a category to itself, so the target is still spent', () => {
    const usual = run(EMPTY_OVERLAY);
    const more = run(overlay({ payments: [payment({}), payment({ id: 'p2', name: 'Sofa', amount: -9000, frequency: 'once' })] }));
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
      payment: payment({ id: 'r', name: 'Rent', amount: -120_000, date: '2027-02-01', categoryId: 'rent', recurringId: 'Rent' }),
      replaces: rent,
      month: '2027-02',
    });
    const applied = applyScenario({ input, overlay: swapped, today: TODAY });
    const { events } = forecast({ ...applied, today: TODAY, months: 3, opening: 200_000 });
    expect(events.filter((event) => event.name === 'Rent').map((event) => [event.date, event.amount])).toEqual([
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
    const { events } = forecast({ ...applyScenario({ input, overlay: layer, today: TODAY }), today: TODAY, months: 3, opening: 200_000 });
    const dates = (name: string) => events.filter((event) => event.name === name).map((event) => event.date);
    expect(dates('Extra')).toEqual(['2027-01-10']);
    expect(dates('Loan')).toEqual([TODAY]);
  });
});

describe('what a month needs', () => {
  it('adds up targets and payments, whichever is more, hidden categories included', () => {
    const [january] = months(EMPTY_OVERLAY, '2027-01');
    expect(january).toMatchObject({ month: '2027-01', income: 300_000, other: 5000 });
    expect(january?.cells.get('rent')).toMatchObject({ target: null, payments: 100_000, need: 100_000 });
    expect(january?.cells.get('food')).toMatchObject({ target: 40_000, payments: 0, need: 40_000 });
    expect(january?.cells.get('car')).toMatchObject({ target: 5000, need: 5000 });
    expect(january?.cells.get('old')).toMatchObject({ target: 1000, need: 1000 });
    expect(january?.needed).toBe(151_000);
    expect(months(EMPTY_OVERLAY, '2027-03', '2027-06').map(({ cells }) => cells.get('food')!.need)).toEqual([0, 50_000]);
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
    expect(february?.cells.get('food')).toMatchObject({ target: 40_000, payments: 4000, need: 44_000 });
    expect(february?.cells.get('rent')?.need).toBe(100_100);
    expect(february?.cells.get('old')).toMatchObject({ target: 1000, payments: 300, need: 1300 });
    expect(february?.other).toBe(5000);
    expect(february?.needed).toBe(155_400);
  });
});
