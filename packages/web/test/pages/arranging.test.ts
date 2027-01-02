import {
  type Account,
  type Category,
  INCOME_CATEGORY_ID,
  type PayeeSummary,
  type RecurringSummary,
  type RecurringTransaction,
  type ScenarioOverlay,
  type SpendingRow,
} from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { getTemporaryId } from '#src/cache/temporary-id.ts';
import { findDefaultAccount } from '#src/pages/AddTransactionPage/default-account.ts';
import { listCategoryOptionsFor } from '#src/pages/CategorisePage/CategoriseForm/category-options.ts';
import { findNextToCategorise, toCategorise } from '#src/pages/CategorisePage/to-categorise.ts';
import { buildShortfall, describeShortfallText } from '#src/pages/CoverPage/shortfall.ts';
import { findTotalBalance } from '#src/pages/DashboardPage/Balances/AccountBalances/total-balance.ts';
import { buildAddedPayment, buildChangedPayment } from '#src/pages/ForecastPage/ScenarioCell/edited-payment.ts';
import { describePayment } from '#src/pages/ForecastPage/ScenarioCell/PaymentRow/describe-payment.ts';
import { findNextIn } from '#src/pages/ForecastPage/scenario/next-in.ts';
import { type Base, buildBlankPayment, listCellPayments, isIncome, buildStandIn } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { groupByDay } from '#src/pages/HistoryPage/by-day.ts';
import { movePlaces } from '#src/pages/MovePage/MoveForm/move-places.ts';
import { listTagsOf } from '#src/components/domain/payees/PayeeTags/tags-of.ts';
import { listMatchingPayees } from '#src/pages/PayeesPage/Payees/arrange-payees.ts';
import { isInactive } from '#src/lib/inactive-schedule.ts';
import { sortPayments } from '#src/pages/RecurringPage/sorting.ts';
import { add, arrange, listIncomeRows } from '#src/pages/ReportsPage/SpendingTable/arrange.ts';
import { isSettingCategory } from '#src/pages/RulesPage/apply-rules.ts';
import { budgetOf, line, savedCategory, savedGroup } from '#test/support/budget-lines.ts';

const TODAY = '2026-12-14';

const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);

const names = (list: readonly { name: string }[]) => list.map(({ name }) => name);

const budget = budgetOf('2026-12', {
  Bills: [line('rent', { available: 300 }), line('power', { available: -50 })],
  Fun: [line('games', { available: 40 })],
});

const account = (fields: Partial<Account>) =>
  ({ closed: false, onBudget: true, bank: null, currency: 'GBP', balance: 0, ...fields }) as Account;

describe('accounts', () => {
  it('add up only when they share a currency', () => {
    expect(findTotalBalance([account({ balance: 500 }), account({ balance: -200 })])).toBe('£3.00');
    expect(findTotalBalance([account({}), account({ currency: 'EUR' })])).toBeNull();
  });

  it('start a new transaction in the first open one, a bank’s if there is one', () => {
    const closed = account({ id: 'closed', closed: true, bank: 'monzo' as never });
    const tracked = account({ id: 'tracked', onBudget: false });
    const cash = account({ id: 'cash' });
    const bank = account({ id: 'bank', bank: 'monzo' as never });
    expect(findDefaultAccount([closed, tracked, cash, bank])?.id).toBe('bank');
    expect(findDefaultAccount([closed, tracked, cash])?.id).toBe('cash');
    expect(findDefaultAccount([closed, tracked])).toBeUndefined();
  });
});

const recent = (id: string, categoryId: string | null) => ({ id, categoryId, amount: -1 });

const item = (amount: number) => ({ key: 'a', amount }) as Parameters<typeof listCategoryOptionsFor>[0]['item'];

const options = (fields: Partial<Parameters<typeof listCategoryOptionsFor>[0]> = {}) =>
  listCategoryOptionsFor({ budget, billsDue: [], item: item(-100), isOnBudget: true, find: '', ...fields });

describe('choosing a category', () => {
  it('says what each would have left', () => {
    expect(options().map(({ id, left }) => [id, left])).toEqual([
      ['rent', 200],
      ['power', -150],
      ['games', -60],
    ]);
    expect(options({ isOnBudget: false })[0]).toMatchObject({ left: 300, risk: null });
    const [rent] = options({ billsDue: [{ categoryId: 'rent', needed: 250, payments: [] }] as never });
    expect(rent?.risk).toMatchObject({ spare: -50, short: 50 });
  });

  it('offers Ready to Assign only for money in, and finds by name', () => {
    const [first] = options({ item: item(100) });
    expect(first?.id).toBe(INCOME_CATEGORY_ID);
    const nothing = options({ item: item(0) });
    expect(ids(nothing)).not.toContain(INCOME_CATEGORY_ID);
    expect(ids(options({ find: ' GAM ' }))).toEqual(['games']);
  });

  it('goes on to the next, then back to the first', () => {
    const list = [{ key: 'a' }, { key: 'b' }, { key: 'c' }] as unknown as Parameters<typeof findNextToCategorise>[0];
    expect(findNextToCategorise(list, list[1]!)).toBe(list[2]);
    expect(findNextToCategorise(list, list[2]!)).toBe(list[0]);
    expect(findNextToCategorise([list[0]!], list[0]!)).toBeUndefined();
  });

  it('adds what’s recent and has no category, once each', () => {
    const found = toCategorise({ toCategorise: [], recent: [recent('a', null), recent('b', 'food'), recent('c', null)] } as never);
    expect(found).toHaveLength(2);
    expect(toCategorise({ toCategorise: found, recent: [recent('a', null)] } as never)).toEqual(found);
  });

  it('for moved money leaves out the one it’s moved to', () => {
    const places = (find: string) => movePlaces({ budget, categoryId: 'rent', find });
    expect(ids(places(''))).toEqual([INCOME_CATEGORY_ID, 'power', 'games']);
    expect(places(' READY ')).toEqual([{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: '', available: budget.readyToAssign }]);
  });

  it('leaves out one that’s still being added', () => {
    const adding = budgetOf('2026-12', { Fun: [line('games', { available: 40 }), line(getTemporaryId())] });
    expect(ids(options({ budget: adding }))).toEqual(['games']);
    expect(ids(movePlaces({ budget: adding, categoryId: 'rent', find: '' }))).toEqual([INCOME_CATEGORY_ID, 'games']);
  });
});

const short = (available: number, needed: number) => {
  const rent = line('rent', { available });
  const risks = [
    { categoryId: 'power', needed: 9999 },
    { categoryId: 'rent', needed },
  ];
  const found = buildShortfall(rent, { billsAtRisk: needed === 0 ? [] : risks } as never);
  return { ...found, text: describeShortfallText(rent, found) };
};

describe('what a category is short of', () => {
  it('is the more of what’s overspent and what its bills need', () => {
    expect(short(-300, 0)).toEqual({ over: 300, bills: 0, short: 300, text: 'rent has spent £3.00 more than it had.' });
    expect(short(200, 500)).toMatchObject({ over: 0, short: 300, text: 'rent has £2.00 for £5.00 of bills still to pay, £3.00 short.' });
    expect(short(-300, 500)).toMatchObject({ short: 500, text: 'rent is £3.00 overspent, and £5.00 short with its bills still to pay.' });
    expect(buildShortfall(line('rent', { available: -1 }), undefined)).toEqual({ over: 1, bills: 0, short: 1 });
  });

  it('is what it’s likely to need before the month ends, when it’s running out early', () => {
    const rent = line('rent', { available: 200 });
    const paces = [
      { categoryId: 'power', short: 9900 },
      { categoryId: 'rent', short: 1200 },
    ];
    const found = buildShortfall(rent, { billsAtRisk: [], paces } as never);
    expect(found).toEqual({ over: 0, bills: 0, short: 1200 });
    expect(describeShortfallText(rent, found)).toBe('rent has £2.00, and is likely to need about £12.00 more this month.');
  });
});

describe('payees', () => {
  const payees = [
    { name: 'Shop', tags: ['food'] },
    { name: 'Cafe', tags: ['treats', 'food'] },
    { name: 'Garage', tags: [] },
  ] as unknown as PayeeSummary[];
  const found = (search: string, linked = '') => names(listMatchingPayees({ payees, search, linked }));

  it('are found by name or tag, the one linked to first', () => {
    expect(found(' SHOP ')).toEqual(['Shop']);
    expect(found('food')).toEqual(['Shop', 'Cafe']);
    expect(found('', 'Garage')).toEqual(['Garage', 'Shop', 'Cafe']);
    expect(listTagsOf(payees)).toEqual(['food', 'treats']);
  });
});

const entryOn = (day: string, id: string) => ({ id, at: `2026-12-${day}T12:00:00Z` }) as never;

describe('the history', () => {
  it('is gathered by day', () => {
    expect(
      groupByDay([entryOn('14', 'a'), entryOn('14', 'b'), entryOn('13', 'c'), entryOn('14', 'd')]).map(({ entries }) => ids(entries)),
    ).toEqual([['a', 'b'], ['c'], ['d']]);
  });
});

const series = (fields: object) => ({ name: 'Rent', query: '', nextDue: null, lastDate: null, ...fields }) as unknown as RecurringSummary;

describe('scheduled payments', () => {
  it('are over once they’ve ended, or been paid with nothing to come', () => {
    const isOver = (fields: object) => isInactive(series(fields), TODAY);
    expect(isOver({ nextDue: '2027-01-01' })).toBe(false);
    expect(isOver({ nextDue: '2027-01-01', lastDate: '2026-12-01' })).toBe(false);
    expect(isOver({})).toBe(false);
    expect(isOver({ lastDate: '2026-12-01' })).toBe(true);
    expect(isOver({ settledByHand: { dismissed: true } })).toBe(true);
    expect(isOver({ settledByHand: { dismissed: false } })).toBe(false);
    expect(isOver({ query: `date <= ${TODAY}`, nextDue: '2027-01-01' })).toBe(true);
    expect(isOver({ query: 'date <= 2026-12-15', nextDue: '2027-01-01' })).toBe(false);
    expect(isOver({ query: 'date <= 2026-12-15' })).toBe(true);
  });

  it('are sorted either way, with those without a date last', () => {
    const list = [
      series({ name: 'B', nextDue: '2027-01-02' }),
      series({ name: 'C' }),
      series({ name: 'A', nextDue: '2027-01-01', lastDate: '2026-12-01' }),
    ];
    type Order = Parameters<typeof sortPayments>[1];
    const sorted = (key: Order['key'], order: Order['order']) => names(sortPayments(list, { key, order })).join('');
    expect(sorted('order', 'descend')).toBe('BCA');
    expect(sorted('name', 'ascend')).toBe('ABC');
    expect(sorted('name', 'descend')).toBe('CBA');
    expect(sorted('next', 'ascend')).toBe('ABC');
    expect(sorted('next', 'descend')).toBe('BAC');
    expect(sorted('last', 'ascend')).toBe('ABC');
  });
});

const row = (categoryId: string | null, ...amounts: number[]) => ({ categoryId, amounts }) as unknown as SpendingRow;

describe('the spending report', () => {
  const categories: Category[] = [
    savedCategory('power', { groupId: 'Bills', sortOrder: 2 }),
    savedCategory('rent', { groupId: 'Bills', sortOrder: 1 }),
    savedCategory('games', { groupId: 'Fun', sortOrder: 1 }),
    savedCategory('lost', { groupId: 'gone', sortOrder: 1 }),
  ];

  it('goes in the budget’s order, with what has no place in it last', () => {
    const sections = arrange({
      rows: [row('power'), row(null), row('rent'), row('lost'), row('deleted')],
      groups: [savedGroup('Fun', 2), savedGroup('Bills', 1)],
      categories,
    });
    expect(sections.map(({ name, rows }) => [name, names(rows)])).toEqual([
      ['Bills', ['rent', 'power']],
      ['Other', ['Uncategorised', 'A deleted category', 'A deleted category']],
    ]);
  });

  it('adds up each month, and lists the kinds of income there were', () => {
    expect(add([row('a', 1, 2), row('b', 10, 20)], 2)).toEqual([11, 22]);
    const both = listIncomeRows([row(null), row(INCOME_CATEGORY_ID)]);
    expect(names(both)).toEqual(['Ready to Assign', 'Uncategorised']);
    const only = listIncomeRows([row(null)]);
    expect(names(only)).toEqual(['Uncategorised']);
  });
});

describe('a rule', () => {
  it('can change categories when it sets one, or makes a transfer', () => {
    expect(isSettingCategory('set category = Food where payee = Shop')).toBe(true);
    expect(isSettingCategory('set transfer = Cash where payee = Shop')).toBe(true);
    expect(isSettingCategory('set memo = Lunch where payee = Shop')).toBe(false);
    expect(isSettingCategory('set category =')).toBe(false);
  });
});

const recurring = (id: string, fields: Partial<RecurringTransaction> = {}) =>
  ({
    id,
    name: id,
    frequency: 'monthly',
    amount: -500,
    categoryId: 'rent',
    query: '',
    anchorDate: '2026-11-20',
    nextDate: null,
    isSalary: false,
    ...fields,
  }) as unknown as RecurringTransaction;

const base = (...schedules: RecurringTransaction[]) =>
  ({ today: TODAY, budget: { categories: [{ id: 'rent' }, { id: 'games' }] }, recurring: schedules }) as unknown as Base;

const overlayOf = (fields: object = {}) => ({ payments: [], stopped: [], ...fields }) as unknown as ScenarioOverlay;

const inCell = ({
  from,
  overlay = overlayOf(),
  applied = from.recurring,
  categoryId = 'rent',
}: {
  from: Base;
  overlay?: ScenarioOverlay;
  applied?: RecurringTransaction[];
  categoryId?: string | null;
}) => listCellPayments({ base: from, overlay, applied, categoryId, month: '2027-01' });

const cell = (month: string) => ({ base: base(recurring('other'), recurring('house')), categoryId: 'rent', month, rule: null });

describe('payments in a scenario', () => {
  it('are the category’s own, in that month, and money out', () => {
    const from = base(
      recurring('house'),
      recurring('toys', { categoryId: 'games' }),
      recurring('pay', { amount: 900 }),
      recurring('gone', { categoryId: 'deleted' }),
    );
    expect(inCell({ from })).toMatchObject([{ kind: 'real', schedule: { id: 'house' }, payments: [{ date: '2027-01-20' }] }]);
    expect(inCell({ from, categoryId: null })).toMatchObject([{ schedule: { id: 'gone' } }]);
    const once = base(recurring('once', { frequency: 'once', anchorDate: '2026-12-20' }));
    expect(inCell({ from: once })).toEqual([]);
  });

  it('say when one stops', () => {
    const from = base(recurring('house'), recurring('other'));
    const overlay = overlayOf({ stopped: [{ recurringId: 'house' }] });
    expect(inCell({ from, overlay }).map(({ kind }) => kind)).toEqual(['stopping', 'real']);
    const applied = [recurring('house', { query: 'date <= 2026-12-31' }), recurring('other')];
    expect(inCell({ from, overlay, applied }).map(({ kind }) => kind)).toEqual(['stopped', 'real']);
  });

  it('are income when money comes in, or it’s the salary', () => {
    expect(isIncome({ amount: 5, isSalary: false })).toBe(true);
    expect(isIncome({ amount: null, isSalary: true })).toBe(true);
    expect(isIncome({ amount: null, isSalary: false })).toBe(false);
    expect(isIncome({ amount: -5, isSalary: false })).toBe(false);
  });

  it('come next from today on', () => {
    const next = (schedule: RecurringTransaction) => findNextIn({ schedule, months: ['2026-12', '2027-01'], today: TODAY })?.date;
    expect(next(recurring('house', { anchorDate: '2026-11-13' }))).toBe('2027-01-13');
    expect(next(recurring('house', { anchorDate: `2026-11-14` }))).toBe(TODAY);
  });

  it('stand in for a real one from its due date, unless it was moved to another month', () => {
    const from = (fields: object, schedule = recurring('house')) =>
      buildStandIn({ schedule, paymentChange: { date: '2027-01-22', due: '2027-01-20', ...fields } as never, today: TODAY });
    expect(from({})).toMatchObject({ date: '2027-01-20', amount: -500, recurringId: 'house', fromTarget: false, until: null });
    expect(from({ due: '2026-12-20' })).toHaveProperty('date', '2027-01-22');
    expect(from({ due: '2026-12-10', date: '2026-12-20' })).toHaveProperty('date', '2026-12-20');
    expect(from({}, recurring('house', { frequency: 'once' }))).toHaveProperty('date', '2027-01-22');
  });

  it('are described with what happens to them', () => {
    const payments = [
      { date: '2026-12-13', amount: -100 },
      { date: '2026-12-14', amount: -200 },
    ] as never;
    const own = (fields: object) =>
      describePayment({ kind: 'own', payment: buildBlankPayment({ date: TODAY, ...fields }), payments }, TODAY);
    expect(own({ recurringId: 'house' })).toMatchObject({
      replaced: 'house',
      amount: -300,
      isPast: false,
      detail: expect.stringContaining('· changed') as string,
    });
    expect(own({ frequency: 'once' })).toMatchObject({
      replaced: null,
      isPast: false,
      detail: expect.stringContaining('only in this scenario') as string,
    });
    const once = recurring('house', { frequency: 'once' });
    const past = [{ date: '2026-12-13', amount: null }] as never;
    expect(describePayment({ kind: 'real', schedule: once, payments: past }, TODAY)).toMatchObject({
      replaced: null,
      isPast: true,
      amount: null,
    });
    expect(describePayment({ kind: 'real', schedule: recurring('house'), payments: past }, TODAY)).toHaveProperty('isPast', false);
    expect(describePayment({ kind: 'stopped', schedule: once, payments: past }, TODAY)).toMatchObject({ replaced: 'house' });
  });

  it('are added from today or the start of the month, and changed as what they are', () => {
    expect(buildAddedPayment('one-off', cell('2026-12'))).toMatchObject({
      kind: 'one-off',
      payment: { date: TODAY, frequency: 'once' },
      replaces: null,
    });
    expect(buildAddedPayment('recurring', cell('2027-01'))).toMatchObject({ payment: { date: '2027-01-01', frequency: 'monthly' } });
    const rule = { kind: 'monthly', every: 1, unit: 'month', repeat: true, dueDate: null, amount: 100, mode: 'add' } as never;
    const change = (fields: object) =>
      buildChangedPayment(
        { kind: 'own', payment: buildBlankPayment({ date: TODAY, ...fields }), payments: [] },
        { ...cell('2027-01'), rule },
      );
    expect(change({ recurringId: 'house' })).toMatchObject({ kind: 'recurring', replaces: { id: 'house' }, target: null });
    expect(change({ frequency: 'once' })).toMatchObject({ kind: 'one-off', replaces: null, target: { rule } });
  });
});
