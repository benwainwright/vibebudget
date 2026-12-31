import { describe, expect, it } from 'bun:test';
import {
  type BudgetInput,
  type Category,
  type CategoryGroup,
  INCOME_CATEGORY_ID,
  LATER_SOURCE,
  planPots,
  getPotMonth,
  findPotOf,
  potSettingsSchema,
} from '#src/index.ts';

const groups: CategoryGroup[] = [
  { id: 'bills', name: 'Bills', sortOrder: 1, potId: 'pot-bills' },
  { id: 'fun', name: 'Fun', sortOrder: 2, potId: null },
];
const category = ({ id, groupId, potId = null }: { id: string; groupId: string; potId?: string | null }): Category => ({
  id,
  groupId,
  name: id,
  sortOrder: 1,
  hidden: false,
  potId,
});
const categories = [
  category({ id: 'rent', groupId: 'bills' }),
  category({ id: 'power', groupId: 'bills' }),
  category({ id: 'holiday', groupId: 'fun', potId: 'pot-holiday' }),
  category({ id: 'games', groupId: 'fun' }),
];

const budget = (overrides: Partial<BudgetInput> = {}): BudgetInput => ({
  groups,
  categories,
  targets: [],
  assignments: [
    { month: '2026-12', categoryId: 'rent', amount: 100_000 },
    { month: '2026-12', categoryId: 'power', amount: 8000 },
    { month: '2026-12', categoryId: 'holiday', amount: 20_000 },
    { month: '2026-12', categoryId: 'games', amount: 3000 },
    { month: '2027-01', categoryId: 'rent', amount: 100_000 },
    { month: '2027-02', categoryId: 'holiday', amount: 5000 },
  ],
  transactions: [
    { date: '2026-12-01', amount: 300_000, categoryId: INCOME_CATEGORY_ID },
    { date: '2026-12-03', amount: -8000, categoryId: 'power' },
  ],
  ...overrides,
});

const pots = [
  { id: 'pot-bills', name: 'Bills', balance: 50_000 },
  { id: 'pot-holiday', name: 'Holiday', balance: 30_000 },
  { id: 'pot-later', name: 'Later', balance: 0 },
  { id: 'pot-other', name: 'Rainy day', balance: 99_999 },
];

const plan = (isIncluded: (move: { potId: string; amount: number }) => boolean, mainBalance = 0) =>
  planPots({
    budget: budget(),
    pots,
    settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 0 },
    mainBalance,
    today: '2026-12-15',
    include: isIncluded,
  });

const planWith = (mainBalance: number | null) =>
  planPots({
    budget: budget(),
    pots,
    settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 10_000 },
    mainBalance,
    today: '2026-12-15',
  });

const planKeeping = (minimum: number) =>
  planPots({
    budget: budget(),
    pots,
    settings: { laterPotId: null, rolloverDays: 0, keepInAccount: 0, potMinimums: { 'pot-holiday': minimum } },
    mainBalance: 1_000_000,
    today: '2026-12-15',
  });

const overspending = (categoryId: string) => ({
  budget: budget({ transactions: [...budget().transactions, { date: '2026-12-04', amount: -900_000, categoryId }] }),
  pots,
  mainBalance: 1_000_000,
});
const holdSettings = { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 0 };

describe('pots', () => {
  it('finds the pot of a category or its group', () => {
    expect(findPotOf(category({ id: 'x', groupId: 'fun', potId: 'p' }), groups)).toBe('p');
    expect(findPotOf(category({ id: 'x', groupId: 'bills' }), groups)).toBe('pot-bills');
    expect(findPotOf(category({ id: 'x', groupId: 'fun' }), groups)).toBeNull();
    expect(findPotOf(category({ id: 'x', groupId: 'gone' }), groups)).toBeNull();
  });

  it('moves to the next month a number of days early', () => {
    expect(getPotMonth('2026-12-20', 0)).toBe('2026-12');
    expect(getPotMonth('2026-12-29', 3)).toBe('2027-01');
  });

  it('fills each pot with what its categories have available, and the later pot with future months', () => {
    const plan = planPots({
      budget: budget(),
      pots,
      settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 0 },
      mainBalance: 1_000_000,
      today: '2026-12-15',
    });
    expect(plan.month).toBe('2026-12');
    expect(plan.missing).toEqual([]);
    expect(plan.pots).toEqual([
      { potId: 'pot-bills', name: 'Bills', balance: 50_000, target: 100_000, sources: ['rent', 'power'], minimum: 0, keptByMinimum: 0 },
      { potId: 'pot-holiday', name: 'Holiday', balance: 30_000, target: 20_000, sources: ['holiday'], minimum: 0, keptByMinimum: 0 },
      { potId: 'pot-later', name: 'Later', balance: 0, target: 105_000, sources: [LATER_SOURCE], minimum: 0, keptByMinimum: 0 },
    ]);
    expect(plan.transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10_000 },
      { potId: 'pot-bills', name: 'Bills', amount: 50_000 },
      { potId: 'pot-later', name: 'Later', amount: 105_000 },
    ]);
  });

  it('makes only the moves asked for, holding nothing back for the rest', () => {
    expect(plan(({ potId }) => potId === 'pot-holiday')).toMatchObject({
      transfers: [{ potId: 'pot-holiday', name: 'Holiday', amount: -10_000 }],
      heldBack: 0,
    });
    expect(plan(({ amount }) => amount > 0, 50_000)).toMatchObject({
      transfers: [{ potId: 'pot-bills', name: 'Bills', amount: 50_000 }],
      heldBack: 105_000,
    });
    expect(plan(() => false).transfers).toEqual([]);
  });

  it.each(['rent', 'games'])('moves nothing while %s is overspent, whether or not it has a pot', (name) => {
    const held = planPots({ ...overspending(name), settings: holdSettings, today: '2026-12-15' });
    expect(held).toMatchObject({ overspent: [name], transfers: [], heldBack: 0 });
  });

  it('waits for this month’s overspending even when next month’s money is due to move early', () => {
    const early = { ...holdSettings, rolloverDays: 3 };
    expect(planPots({ ...overspending('games'), settings: early, today: '2026-12-29' })).toMatchObject({
      month: '2027-01',
      overspent: ['games'],
      transfers: [],
    });
    expect(planPots({ ...overspending('games'), settings: holdSettings, today: '2027-01-01' })).toMatchObject({ overspent: [] });
  });

  it('moves next month out of the later pot when the month is about to turn', () => {
    const plan = planPots({
      budget: budget(),
      pots: [...pots.slice(0, 2), { id: 'pot-later', name: 'Later', balance: 105_000 }],
      settings: { laterPotId: 'pot-later', rolloverDays: 3, keepInAccount: 0 },
      mainBalance: 1_000_000,
      today: '2026-12-29',
    });
    expect(plan.month).toBe('2027-01');
    expect(plan.transfers).toEqual([
      { potId: 'pot-later', name: 'Later', amount: -100_000 },
      { potId: 'pot-holiday', name: 'Holiday', amount: -10_000 },
      { potId: 'pot-bills', name: 'Bills', amount: 150_000 },
    ]);
  });

  it('skips pots the bank no longer has, and never asks a pot to hold less than nothing', () => {
    const plan = planPots({
      budget: budget({ assignments: [{ month: '2027-01', categoryId: 'games', amount: -500 }] }),
      pots: [{ id: 'pot-bills', name: 'Bills', balance: 0 }],
      settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 0 },
      mainBalance: 0,
      today: '2026-12-15',
    });
    expect(plan.missing).toEqual(['pot-holiday', 'pot-later']);
    expect(plan.transfers).toEqual([]);
  });

  it('keeps money in the account for payments, topping pots up only with what is spare', () => {
    expect(planWith(60_000).transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10_000 },
      { potId: 'pot-bills', name: 'Bills', amount: 50_000 },
      { potId: 'pot-later', name: 'Later', amount: 10_000 },
    ]);
    expect(planWith(60_000).heldBack).toBe(95_000);

    expect(planWith(5000).transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10_000 },
      { potId: 'pot-bills', name: 'Bills', amount: 5000 },
    ]);
    expect(planWith(5000).heldBack).toBe(150_000);

    expect(planWith(null).transfers).toEqual([{ potId: 'pot-holiday', name: 'Holiday', amount: -10_000 }]);
  });

  it('takes money out of a pot only down to its minimum, leaving the rest in it', () => {
    expect(planKeeping(25_000).pots.find((pot) => pot.potId === 'pot-holiday')).toMatchObject({ minimum: 25_000, keptByMinimum: 5000 });
    expect(planKeeping(25_000).transfers[0]).toEqual({ potId: 'pot-holiday', name: 'Holiday', amount: -5000 });

    expect(planKeeping(40_000).pots.find((pot) => pot.potId === 'pot-holiday')).toMatchObject({ keptByMinimum: 10_000 });
    expect(planKeeping(40_000).transfers.map((transfer) => transfer.potId)).toEqual(['pot-bills']);

    expect(planKeeping(15_000).transfers[0]).toEqual({ potId: 'pot-holiday', name: 'Holiday', amount: -10_000 });
    expect(potSettingsSchema.safeParse({ potMinimums: { 'pot-holiday': -1 } }).success).toBe(false);
  });

  it('empties the later pot, and no more, when later months have had money taken out', () => {
    const plan = planPots({
      budget: budget({ assignments: [{ month: '2027-01', categoryId: 'rent', amount: -5000 }] }),
      pots: [{ id: 'pot-later', name: 'Later', balance: 2000 }],
      settings: holdSettings,
      mainBalance: 1_000_000,
      today: '2026-12-15',
    });
    expect(plan.pots.find(({ potId }) => potId === 'pot-later')).toMatchObject({ target: 0 });
  });

  it('leaves the later pot out when there is none', () => {
    const plan = planPots({
      budget: budget({ categories: [category({ id: 'ghost', groupId: 'none', potId: 'pot-x' })] }),
      pots,
      settings: { laterPotId: null, rolloverDays: 0, keepInAccount: 0 },
      mainBalance: 0,
      today: '2026-12-15',
    });
    expect(plan.pots).toEqual([]);
  });

  it('checks pot settings', () => {
    expect(potSettingsSchema.parse({ rolloverDays: 3 })).toEqual({ rolloverDays: 3 });
    expect(potSettingsSchema.safeParse({ rolloverDays: 40 }).success).toBe(false);
  });
});

describe('without a pot for later months', () => {
  it('looks for no pot to put their money in', () => {
    const settings = { laterPotId: null, rolloverDays: 0, keepInAccount: 0 };
    const planned = planPots({ budget: budget(), pots, settings, mainBalance: 0, today: '2026-12-15' });
    expect(planned.missing).toEqual([]);
    expect(planned.pots.map((pot) => pot.potId)).toEqual(['pot-bills', 'pot-holiday']);
  });
});
