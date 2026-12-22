import { describe, expect, it } from 'vitest';
import {
  INCOME_CATEGORY_ID,
  LATER_SOURCE,
  planPots,
  potMonth,
  potOf,
  potSettingsSchema,
  type BudgetInput,
  type Category,
  type CategoryGroup,
} from '../src/index.ts';

const groups: CategoryGroup[] = [
  { id: 'bills', name: 'Bills', sortOrder: 1, potId: 'pot-bills' },
  { id: 'fun', name: 'Fun', sortOrder: 2, potId: null },
];
const category = (id: string, groupId: string, potId: string | null = null): Category => ({
  id,
  groupId,
  name: id,
  sortOrder: 1,
  hidden: false,
  potId,
});
const categories = [
  category('rent', 'bills'),
  category('power', 'bills'),
  category('holiday', 'fun', 'pot-holiday'),
  category('games', 'fun'),
];

const budget = (overrides: Partial<BudgetInput> = {}): BudgetInput => ({
  groups,
  categories,
  targets: [],
  assignments: [
    { month: '2026-12', categoryId: 'rent', amount: 100000 },
    { month: '2026-12', categoryId: 'power', amount: 8000 },
    { month: '2026-12', categoryId: 'holiday', amount: 20000 },
    { month: '2026-12', categoryId: 'games', amount: 3000 },
    { month: '2027-01', categoryId: 'rent', amount: 100000 },
    { month: '2027-02', categoryId: 'holiday', amount: 5000 },
  ],
  transactions: [
    { date: '2026-12-01', amount: 300000, categoryId: INCOME_CATEGORY_ID },
    { date: '2026-12-03', amount: -10000, categoryId: 'power' },
  ],
  ...overrides,
});

const pots = [
  { id: 'pot-bills', name: 'Bills', balance: 50000 },
  { id: 'pot-holiday', name: 'Holiday', balance: 30000 },
  { id: 'pot-later', name: 'Later', balance: 0 },
  { id: 'pot-other', name: 'Rainy day', balance: 99999 },
];

describe('pots', () => {
  it('finds the pot of a category or its group', () => {
    expect(potOf(category('x', 'fun', 'p'), groups)).toBe('p');
    expect(potOf(category('x', 'bills'), groups)).toBe('pot-bills');
    expect(potOf(category('x', 'fun'), groups)).toBeNull();
    expect(potOf(category('x', 'gone'), groups)).toBeNull();
  });

  it('moves to the next month a number of days early', () => {
    expect(potMonth('2026-12-20', 0)).toBe('2026-12');
    expect(potMonth('2026-12-29', 3)).toBe('2027-01');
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
      // Power is overspent, so it counts as nothing.
      { potId: 'pot-bills', name: 'Bills', balance: 50000, target: 100000, sources: ['rent', 'power'], minimum: 0, keptByMinimum: 0 },
      { potId: 'pot-holiday', name: 'Holiday', balance: 30000, target: 20000, sources: ['holiday'], minimum: 0, keptByMinimum: 0 },
      { potId: 'pot-later', name: 'Later', balance: 0, target: 105000, sources: [LATER_SOURCE], minimum: 0, keptByMinimum: 0 },
    ]);
    expect(plan.transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10000 },
      { potId: 'pot-bills', name: 'Bills', amount: 50000 },
      { potId: 'pot-later', name: 'Later', amount: 105000 },
    ]);
  });

  it('makes only the moves asked for, holding nothing back for the rest', () => {
    const plan = (include: (move: { potId: string; amount: number }) => boolean, mainBalance = 0) =>
      planPots({
        budget: budget(),
        pots,
        settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 0 },
        mainBalance,
        today: '2026-12-15',
        include,
      });
    expect(plan(({ potId }) => potId === 'pot-holiday')).toMatchObject({
      transfers: [{ potId: 'pot-holiday', name: 'Holiday', amount: -10000 }],
      heldBack: 0,
    });
    expect(plan(({ amount }) => amount > 0, 50000)).toMatchObject({
      transfers: [{ potId: 'pot-bills', name: 'Bills', amount: 50000 }],
      heldBack: 105000,
    });
    expect(plan(() => false).transfers).toEqual([]);
  });

  it('moves next month out of the later pot when the month is about to turn', () => {
    const plan = planPots({
      budget: budget(),
      pots: [...pots.slice(0, 2), { id: 'pot-later', name: 'Later', balance: 105000 }],
      settings: { laterPotId: 'pot-later', rolloverDays: 3, keepInAccount: 0 },
      mainBalance: 1_000_000,
      today: '2026-12-29',
    });
    expect(plan.month).toBe('2027-01');
    expect(plan.transfers).toEqual([
      { potId: 'pot-later', name: 'Later', amount: -100000 },
      { potId: 'pot-holiday', name: 'Holiday', amount: -10000 },
      { potId: 'pot-bills', name: 'Bills', amount: 150000 },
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
    const plan = (mainBalance: number | null) =>
      planPots({
        budget: budget(),
        pots,
        settings: { laterPotId: 'pot-later', rolloverDays: 0, keepInAccount: 10000 },
        mainBalance,
        today: '2026-12-15',
      });
    // £600 in the account, £100 kept back, plus the £100 the holiday pot gives up: £600 can go in.
    expect(plan(60000).transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10000 },
      { potId: 'pot-bills', name: 'Bills', amount: 50000 },
      { potId: 'pot-later', name: 'Later', amount: 10000 },
    ]);
    expect(plan(60000).heldBack).toBe(95000);
    // £50 in the account: the holiday pot's £100 brings it to £150, so £50 can go in.
    expect(plan(5000).transfers).toEqual([
      { potId: 'pot-holiday', name: 'Holiday', amount: -10000 },
      { potId: 'pot-bills', name: 'Bills', amount: 5000 },
    ]);
    expect(plan(5000).heldBack).toBe(150000);
    // Without a balance from the bank, nothing goes in.
    expect(plan(null).transfers).toEqual([{ potId: 'pot-holiday', name: 'Holiday', amount: -10000 }]);
  });

  it('takes money out of a pot only down to its minimum, leaving the rest in it', () => {
    const plan = (minimum: number) =>
      planPots({
        budget: budget(),
        pots,
        settings: { laterPotId: null, rolloverDays: 0, keepInAccount: 0, potMinimums: { 'pot-holiday': minimum } },
        mainBalance: 1_000_000,
        today: '2026-12-15',
      });
    // Holiday holds £300 and its categories have £200: a £250 minimum lets £50 out, and keeps £50 back.
    expect(plan(25000).pots.find((pot) => pot.potId === 'pot-holiday')).toMatchObject({ minimum: 25000, keptByMinimum: 5000 });
    expect(plan(25000).transfers[0]).toEqual({ potId: 'pot-holiday', name: 'Holiday', amount: -5000 });
    // At or above what it holds, nothing comes out.
    expect(plan(40000).pots.find((pot) => pot.potId === 'pot-holiday')).toMatchObject({ keptByMinimum: 10000 });
    expect(plan(40000).transfers.map((transfer) => transfer.potId)).toEqual(['pot-bills']);
    // Below what its categories have, it changes nothing.
    expect(plan(15000).transfers[0]).toEqual({ potId: 'pot-holiday', name: 'Holiday', amount: -10000 });
    expect(potSettingsSchema.safeParse({ potMinimums: { 'pot-holiday': -1 } }).success).toBe(false);
  });

  it('leaves the later pot out when there is none', () => {
    const plan = planPots({
      budget: budget({ categories: [category('ghost', 'none', 'pot-x')] }),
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
