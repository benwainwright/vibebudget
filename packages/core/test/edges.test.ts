import { describe, expect, it } from 'vitest';
import {
  billsShort,
  dateBounds,
  fitSplits,
  isPaid,
  leftoverCounts,
  payPeriod,
  paymentChangeSchema,
  pendingCategorySchema,
  scenarioMonth,
  scenarioTargetIn,
  setScenarioSnooze,
  similarPayments,
  updateRecurringSchema,
  EMPTY_OVERLAY,
  INCOME_CATEGORY_ID,
  MoneyAges,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  applyScenario,
  autoBudget,
  automate,
  billsDue,
  computeBudget,
  findSchedules,
  forecast,
  forecastQuerySchema,
  fuzzyIncludes,
  handEntrySchema,
  historyQuerySchema,
  normaliseTag,
  occurrences,
  pairDistance,
  parseMonzoExport,
  parseQuery,
  parseRuleStatement,
  payDays,
  payeesAlike,
  recognises,
  reportActivityQuerySchema,
  reportQuerySchema,
  recurringSchema,
  restoreSchedule,
  savePayment,
  splitsSchema,
  stopSchedule,
  targetDates,
  transactionQuerySchema,
  upcomingQuerySchema,
  withScheduled,
  type BudgetInput,
  type Category,
  type CategoryTarget,
  type RecurringTransaction,
  type ScenarioOverlay,
  type ScenarioPayment,
  type Transaction,
} from '../src/index.ts';
import { matchesQueryText } from '../src/query/index.ts';

/*
 * Edges that mutation testing found nothing checked: a day either side of a
 * limit, nothing at all, and lists that arrive in another order.
 */

const schedule = (id: string, fields: Partial<RecurringTransaction> = {}): RecurringTransaction => ({
  id,
  name: id,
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
const category = (id: string, sortOrder = 0): Category => ({ id, groupId: 'g', name: id, sortOrder, hidden: false, potId: null });
const budget = (fields: Partial<BudgetInput> & { ids?: string[] } = {}): BudgetInput => {
  const { ids = ['bills', 'fun'], ...rest } = fields;
  return {
    groups: [{ id: 'g', name: 'Everything', sortOrder: 0, potId: null }],
    categories: ids.map((id, index) => category(id, index)),
    targets: [],
    assignments: [],
    transactions: [],
    ...rest,
  };
};
const income = (amount: number, date = '2026-12-01') => ({ date, amount, categoryId: INCOME_CATEGORY_ID });
const today = '2026-12-16';

describe('the budget', () => {
  it('lists categories in their order, then by name, whatever order they come in', () => {
    const categories = [category('c', 2), category('b', 1), category('a', 2), category('d', 0)];
    const [group] = computeBudget(budget({ categories }), '2026-12').groups;
    expect(group?.categories.map((line) => line.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});

describe('what auto budget takes back from a category without a target', () => {
  const takenFrom = (id: string, schedules: RecurringTransaction[], fields: Partial<BudgetInput> = {}, on = today) => {
    const input = budget({
      assignments: [{ month: '2026-12', categoryId: 'bills', amount: 100000 }],
      transactions: [income(100000)],
      ...fields,
    });
    const step = autoBudget({ budget: input, schedules, paid: new Map(), today: on }).steps.find(
      ({ reason, categoryId }) => reason.kind === 'overfunded' && categoryId === id,
    );
    return step && step.amount;
  };
  const bill = (fields: Partial<RecurringTransaction>) => schedule('Bill', { categoryId: 'bills', amount: -10000, ...fields });

  it('keeps what’s due by the last day of next month, beyond what next month has of its own', () => {
    expect(takenFrom('bills', [bill({ anchorDate: '2026-12-31' })])).toBe(-80000);
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-31', frequency: 'once' })])).toBe(-90000);
    const own = [
      { month: '2026-12', categoryId: 'bills', amount: 100000 },
      { month: '2027-01', categoryId: 'bills', amount: 10000 },
    ];
    // Next month's is paid with next month's own, but not this month's last day's.
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-31', frequency: 'once' })], { assignments: own })).toBe(-100000);
    expect(takenFrom('bills', [bill({ anchorDate: '2026-12-31', frequency: 'once' })], { assignments: own })).toBe(-90000);
  });

  it('keeps one payment of a yearly bill, however far off, and none of a monthly one beyond next month', () => {
    expect(takenFrom('bills', [bill({ anchorDate: '2027-08-05', frequency: 'yearly' })])).toBe(-90000);
    expect(takenFrom('bills', [bill({ anchorDate: '2027-08-05', frequency: 'monthly' })])).toBe(-100000);
    // Next month's own money is for next month's bills, not for one after it.
    const assignments = [
      { month: '2026-12', categoryId: 'bills', amount: 100000 },
      { month: '2027-01', categoryId: 'bills', amount: 10000 },
    ];
    expect(takenFrom('bills', [bill({ anchorDate: '2027-02-01', frequency: 'yearly' })], { assignments })).toBe(-90000);
    // Next month's yearly one is all that counts of it.
    expect(takenFrom('bills', [bill({ anchorDate: '2027-01-05', frequency: 'yearly' })])).toBe(-90000);
  });

  it('leaves one alone only for a target of its own that has yet to start', () => {
    const target = (categoryId: string, month: string) => ({ targets: [{ categoryId, month, amount: 5000 }] });
    expect(takenFrom('bills', [], target('bills', '2027-02'))).toBeUndefined();
    expect(takenFrom('bills', [], target('fun', '2027-02'))).toBe(-100000);
    // One that has ended isn't coming back.
    const ended = [
      { categoryId: 'bills', month: '2026-10', amount: 5000 },
      { categoryId: 'bills', month: '2026-12', amount: null },
    ];
    expect(takenFrom('bills', [], { targets: ended })).toBe(-100000);
  });

  it('keeps what a target’s payments before the next pay day need, but not that day’s own', () => {
    const targets: CategoryTarget[] = [{ categoryId: 'bills', month: '2026-12', amount: 20000 }];
    const pay = schedule('Pay', { isSalary: true, amount: 200000, anchorDate: '2027-01-10', categoryId: INCOME_CATEGORY_ID });
    const due = (anchorDate: string) => [pay, bill({ anchorDate, frequency: 'once', amount: -95000 })];
    expect(takenFrom('bills', due('2027-01-09'), { targets })).toBe(-5000);
    expect(takenFrom('bills', due('2027-01-10'), { targets })).toBe(-80000);
  });
});

describe('bills due this pay period', () => {
  const lines = (available: Record<string, number>, month: string) => {
    const assignments = Object.entries(available).map(([categoryId, amount]) => ({ month, categoryId, amount }));
    return computeBudget(budget({ assignments }), month);
  };
  const bill = (id: string, anchorDate: string, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { categoryId: 'bills', amount: -10000, anchorDate, frequency: 'once', ...fields });
  const due = (recurring: RecurringTransaction[], later: number, on = today) =>
    billsDue(
      lines({ bills: 0 }, '2026-12'),
      recurring,
      [],
      { from: '2026-12-01', to: '2027-01-20', fromPay: true },
      on,
      lines({ bills: later }, '2027-01'),
    ).map(({ needed, payments }) => [needed, ...payments.map(({ name, amount, status }) => `${name} ${amount} ${status}`)]);

  it('spends a later month’s own money on its bills once, soonest first, and not on this month’s last day', () => {
    const recurring = [bill('A', '2026-12-31'), bill('B', '2027-01-01'), bill('C', '2027-01-02')];
    expect(due(recurring, 15000)).toEqual([[15000, 'A -10000 due', 'C -5000 due']]);
    expect(due([bill('B', '2027-01-01')], 10000)).toEqual([]);
  });

  it('calls one late only once its days of grace are over, and leaves out ones that need nothing', () => {
    expect(due([bill('A', '2026-12-09')], 0)).toEqual([[10000, 'A -10000 due']]);
    expect(due([bill('A', '2026-12-08')], 0)).toEqual([[10000, 'A -10000 late']]);
    const nothing = [
      bill('Free', '2026-12-20', { amount: 0 }),
      bill('Refund', '2026-12-20', { amount: 500 }),
      bill('Any', '2026-12-20', { amount: null }),
      bill('Nobody’s', '2026-12-20', { categoryId: null }),
    ];
    expect(due(nothing, 0)).toEqual([]);
  });
});

describe('a month with its scheduled payments', () => {
  const month = (
    recurring: RecurringTransaction[],
    fields: Partial<BudgetInput> = {},
    shown = '2026-12',
    matches: { recurringId: string; date: string }[] = [],
  ) => {
    const input = computeBudget(budget(fields), shown);
    const pay = { from: '2026-12-01', to: '2027-01-20', fromPay: true };
    return withScheduled(input, recurring, matches, today, pay).groups[0]?.categories[0];
  };
  const bill = (id: string, anchorDate: string, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { categoryId: 'bills', amount: -10000, anchorDate, frequency: 'once', ...fields });

  it('stops at the last day of the month, for the list and what’s short', () => {
    const line = month([bill('Last', '2026-12-31'), bill('First', '2027-01-01'), bill('Other', '2026-12-20', { categoryId: null })]);
    expect(line?.scheduled.map(({ name }) => name)).toEqual(['Last']);
    expect(line?.billsShort).toBe(10000);
  });

  it('is late only once its days of grace are over, and never short in a month that’s gone', () => {
    const status = (date: string) => month([bill('A', date)])?.scheduled[0]?.status;
    expect(status('2026-12-09')).toBe('due');
    expect(status('2026-12-08')).toBe('late');
    expect(month([bill('Old', '2026-11-20')], {}, '2026-11')).toMatchObject({ billsShort: 0, scheduled: [{ status: 'late' }] });
  });

  it('counts only a schedule’s own payments as settling what’s owed before a later month', () => {
    const matches = [{ recurringId: 'Someone else’s', date: '2026-12-20' }];
    expect(month([bill('A', '2026-12-20')], {}, '2027-01', matches)?.owedBefore).toBe(10000);
    expect(month([bill('A', '2026-12-20')], {}, '2027-01', [{ recurringId: 'A', date: '2026-12-20' }])?.owedBefore).toBe(0);
    // Due on the month's own first day, it isn't owed before it, and money in never is.
    expect(month([bill('A', '2027-01-01'), bill('In', '2026-12-20', { amount: 500 })], {}, '2027-01')?.owedBefore).toBe(0);
  });

  it('puts what was left over, not what this month added or spent, on earlier payments', () => {
    const fields = {
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 7000 },
        { month: '2027-01', categoryId: 'bills', amount: 4000 },
      ],
      transactions: [{ date: '2027-01-02', amount: -1000, categoryId: 'bills' }],
    };
    expect(month([bill('A', '2026-12-20')], fields, '2027-01')).toMatchObject({ owedBefore: 10000, leftoverNotCounted: 7000 });
  });
});

describe('the forecast', () => {
  const run = (recurring: RecurringTransaction[], fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
    forecast({ today, months: 1, opening: 0, recurring, matches: [], budget: budget(), ...fields });
  const once = (id: string, anchorDate: string, amount: number, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { frequency: 'once', anchorDate, amount, ...fields });

  it('counts a day’s money in before its money out, whatever their names', () => {
    const { events, firstShortDay } = run([once('Bill', '2026-12-20', -5000), once('Pay', '2026-12-20', 5000)]);
    expect(events.map(({ name, balance }) => [name, balance])).toEqual([
      ['Pay', 5000],
      ['Bill', 0],
    ]);
    // Down to nothing isn't short.
    expect(firstShortDay).toBeNull();
  });

  it('says which payments came late, and leaves out one of any amount', () => {
    const { events } = run([once('Late', '2026-12-14', -100), once('Today', today, -100), once('Any', '2026-12-20', 0, { amount: null })]);
    expect(events.map(({ name, date, late }) => [name, date, late])).toEqual([
      ['Late', today, true],
      ['Today', today, false],
    ]);
  });

  it('has only the days asked for, and splits each month’s money into in and out', () => {
    const { days, months, opening } = run(
      [once('Pay', '2026-12-18', 5000), once('Bill', '2026-12-19', -2000), once('New', '2027-01-04', -500)],
      {
        between: { from: '2026-12-19', to: '2027-01-05' },
      },
    );
    expect([days[0]?.date, days.at(-1)?.date, days.length]).toEqual(['2026-12-19', '2027-01-05', 18]);
    expect(opening).toBe(5000);
    expect(months.map(({ income, bills, closing }) => [income, bills, closing])).toEqual([
      [0, -2000, 3000],
      [0, -500, 2500],
    ]);
    const whole = run([once('Pay', '2026-12-18', 5000), once('Bill', '2026-12-19', -2000)]);
    expect(whole.months[0]).toMatchObject({ income: 5000, bills: -2000 });
  });

  it('is short of a payment’s part a category doesn’t have, and ages only what it does', () => {
    const split = (due: string, bills: number, fun: number) => ({
      due,
      date: due,
      amount: bills + fun,
      splits: [
        { categoryId: 'bills', amount: bills },
        { categoryId: 'fun', amount: fun },
      ],
    });
    const bill = once('Bill', '2026-12-21', -8000, { categoryId: 'bills', changes: [split('2026-12-21', -5000, -3000)] });
    const input = budget({
      assignments: [
        { month: '2026-12', categoryId: 'bills', amount: 5000 },
        { month: '2026-12', categoryId: 'fun', amount: 1000 },
      ],
      transactions: [income(6000)],
    });
    const [event] = run([bill], { budget: input, opening: 60000 }).events;
    expect(event).toMatchObject({ name: 'Bill', amount: -8000, short: 2000, age: 20 });
  });

  it('treats money in without a category as income to share out, and a payment without one as nobody’s', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 4000 }];
    const { events } = run([once('Gift', '2027-01-04', 4000), once('Odd', '2026-12-20', 0)], { budget: budget({ targets }) });
    expect(events.find(({ name }) => name === 'fun')).toMatchObject({ amount: -4000, funded: 4000, short: 0 });
    expect(events.find(({ name }) => name === 'Odd')).toMatchObject({ amount: 0, short: 0 });
  });

  it('shows days gone by with what was set aside then: last month’s, then this month’s', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-10', amount: 60000, kind: 'custom', mode: 'add', dueDate: '2027-06-05', repeat: false },
    ];
    const input = budget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(9000, '2026-11-01')],
    });
    const result = run([], {
      budget: input,
      opening: 9000,
      recent: [{ date: '2026-12-01', amount: 4000 }],
      between: { from: today, to: '2027-01-31' },
    });
    // 9,000 now, less 4,000 that came on the 1st, less 1,000 set aside in November.
    const [december] = result.months;
    expect(december?.growth).toBe((december?.lowest.balance as number) - 4000);
    expect(december?.lowest).toMatchObject({ balance: 0 });
  });

  it('puts a share away on its day even when that’s today, or the last one shown', () => {
    const targets = (dueDate: string): CategoryTarget[] => [
      { categoryId: 'fun', month: '2026-12', amount: 12000, kind: 'custom', mode: 'add', dueDate, repeat: false },
    ];
    const input = (dueDate: string) => budget({ targets: targets(dueDate), transactions: [income(50000)] });
    const shares = (dueDate: string, to: string) =>
      run([], { budget: input(dueDate), opening: 50000, between: { from: today, to } })
        .events.filter(({ kind }) => kind === 'saving')
        .map(({ date, late }) => [date, late]);
    expect(shares('2027-06-16', '2026-12-31')).toEqual([[today, false]]);
    expect(shares('2027-06-30', '2026-12-30')).toEqual([['2026-12-30', false]]);
    expect(shares('2027-06-15', '2026-12-31')).toEqual([[today, true]]);
  });
});

describe('how old money is', () => {
  it('takes months in order, and the oldest by date first, however they were recorded', () => {
    const ages = new MoneyAges(
      [
        { month: '2026-12', categoryId: 'a', amount: -50 },
        { month: '2026-11', categoryId: 'a', amount: 100 },
      ],
      [],
      today,
    );
    // December took 50 of November's back.
    expect(ages.spend('a', '2026-12-01', 100, 100).amount).toBe(50);

    const later = new MoneyAges([], [], today);
    later.budget('a', { month: '2026-12', date: '2026-12-10', amount: 100 });
    later.budget('a', { month: '2026-11', date: '2026-11-30', amount: 100 });
    expect(later.spend('a', '2026-12-20', 100, 200)).toEqual({ amount: 100, pennyDays: 2000 });
    // What's spent has gone for good.
    expect(later.spend('a', '2026-12-20', 500, 100)).toEqual({ amount: 100, pennyDays: 1000 });
  });

  it('takes money back only from its own month and earlier ones', () => {
    const ages = new MoneyAges([], [], today);
    ages.budget('a', { month: '2026-12', date: '2026-12-01', amount: 100 });
    ages.budget('a', { month: '2027-01', date: '2026-12-02', amount: 100 });
    ages.budget('a', { month: '2026-12', date: '2026-12-03', amount: -60 });
    expect(ages.spend('a', '2026-12-31', 500, 100).amount).toBe(40);
    expect(ages.spend('a', '2027-01-01', 500, 100).amount).toBe(100);
  });

  it('dates only what wasn’t recorded from the 1st', () => {
    const ages = new MoneyAges(
      [{ month: '2026-12', categoryId: 'a', amount: 300 }],
      [{ month: '2026-12', categoryId: 'a', date: '2026-12-11', amount: 100 }],
      today,
    );
    expect(ages.spend('a', '2026-12-21', 300, 300)).toEqual({ amount: 300, pennyDays: 200 * 20 + 100 * 10 });
  });
});

describe('finding schedules', () => {
  let made = 0;
  const tx = (date: string, amount: number, fields: Partial<Transaction> = {}): Transaction => ({
    id: `e${made++}`,
    accountId: 'acc',
    date,
    amount,
    payee: 'Gym',
    memo: '',
    memoByHand: false,
    note: '',
    tags: [],
    categoryId: null,
    categoryByHand: false,
    source: 'bank',
    recurringId: null,
    splits: [],
    transferAccountId: null,
    ...fields,
  });
  const dates = ['2026-10-05', '2026-11-05', '2026-12-05'];

  it('finds them in any order', () => {
    const [first, second, third] = dates.map((date) => tx(date, -2000)) as [Transaction, Transaction, Transaction];
    expect(findSchedules([third, first, second], [], today)).toMatchObject([{ firstDate: '2026-10-05', lastDate: '2026-12-05', count: 3 }]);
  });

  it('keeps two subscriptions to one payee apart, however they’re mixed up', () => {
    const mixed = dates.flatMap((date) => [tx(date, -5000), tx(date, -2000)]);
    expect(
      findSchedules(mixed, [], today)
        .map(({ amount }) => amount)
        .sort((a, b) => a - b),
    ).toEqual([-5000, -2000]);
  });

  it('keeps money in and money out apart', () => {
    const back = dates.map((date) => tx(date.replace('-05', '-06'), 2000));
    const out = dates.map((date) => tx(date, -2000));
    expect(findSchedules([...back, ...out], [], today).map(({ key }) => key)).toEqual(['in:gym:monthly:20', 'out:gym:monthly:20']);
    // Two of each is too few, though it's four in all.
    expect(findSchedules([...back.slice(1), ...out.slice(1)], [], today)).toEqual([]);
  });

  it('leaves out transfers to an account of yours, whichever way they’re marked', () => {
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { transferAccountId: 'pot' })),
        [],
        today,
      ),
    ).toEqual([]);
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { categoryId: TRANSFER_CATEGORY_ID })),
        [],
        today,
      ),
    ).toEqual([]);
    expect(
      findSchedules(
        dates.map((date) => tx(date, -2000, { categoryId: SPLIT_CATEGORY_ID })),
        [],
        today,
      ),
    ).toEqual([]);
  });

  it('counts one from today, and expects one until its days of grace are over', () => {
    const monthly = ['2026-10-16', '2026-11-16', today].map((date) => tx(date, -2000));
    expect(findSchedules(monthly, [], today)).toHaveLength(1);
    // The next was due on 5 January.
    const found = (on: string) =>
      findSchedules(
        dates.map((date) => tx(date, -2000)),
        [],
        on,
      ).length;
    expect(found('2027-01-12')).toBe(1);
    expect(found('2027-01-13')).toBe(0);
  });

  it('needs most of the gaps to fit', () => {
    const odd = ['2026-09-01', '2026-09-08', '2026-09-20', '2026-10-05', '2026-11-05', '2026-12-05'];
    expect(
      findSchedules(
        odd.map((date) => tx(date, -2000)),
        [],
        today,
      ),
    ).toEqual([]);
  });

  it('puts the one with more payments first when both came last on a day', () => {
    const more = ['2026-09-05', ...dates].map((date) => tx(date, -2000, { payee: 'Zoo' }));
    const fewer = dates.map((date) => tx(date, -2000));
    expect(findSchedules([...fewer, ...more], [], today).map(({ name }) => name)).toEqual(['Zoo', 'Gym']);
  });
});

describe('text that’s nearly right', () => {
  it('counts two letters swapped as one typo, but not two that only look it', () => {
    expect(fuzzyIncludes('netflix', 'nteflix')).toBe(true);
    expect(fuzzyIncludes('My Netflix', 'netfilx')).toBe(true);
    // The first letters are swapped in one word, but in the other only one of the two is there.
    expect(fuzzyIncludes('netflix', 'ntaflix')).toBe(false);
    expect(fuzzyIncludes('netflix', 'aneflix')).toBe(false);
    // Two swaps are two typos, one too many.
    expect(fuzzyIncludes('netflix', 'ntefilx')).toBe(false);
    // The last letter counts too.
    expect(fuzzyIncludes('spotify', 'spotxfy')).toBe(true);
    expect(fuzzyIncludes('spotify', 'sbotyfi')).toBe(false);
  });

  it('pairs payees and amounts by how near they are', () => {
    const typed = { date: '2026-12-10', amount: -1000, payee: 'Tesco' };
    const far = (fields: Partial<typeof typed>) => pairDistance(typed, { ...typed, payee: 'Shell', ...fields });
    expect(far({})).toBe(0);
    expect(far({ amount: -1100 })).toBe(100);
    expect(far({ date: '2026-12-12' })).toBe(200);
    expect(far({ date: '2026-12-08' })).toBe(200);
    expect(payeesAlike('Tesco', '')).toBe(false);
    expect(payeesAlike('Tesco', 'te')).toBe(false);
    expect(payeesAlike('TfL', 'TFL TRAVEL')).toBe(true);
    // Scraps of two letters in common say nothing.
    expect(payeesAlike('Go Ape', 'GO SPORT')).toBe(false);
  });
});

describe('schedules and rules', () => {
  it('puts pay days in order when two salaries come', () => {
    const pay = (id: string, anchorDate: string) => schedule(id, { isSalary: true, anchorDate, amount: 1 });
    expect(payDays([pay('b', '2026-12-28'), pay('a', '2026-12-18')], today, '2026-12-31')).toEqual(['2026-12-18', '2026-12-28']);
  });

  it('keeps a first payment with its own date inside the days asked for', () => {
    const late = { frequency: 'monthly' as const, anchorDate: '2026-12-10', nextDate: '2027-01-14' };
    expect(occurrences(late, '2026-11-01', '2026-12-09')).toEqual([]);
    expect(occurrences(late, '2026-12-10', '2027-01-14')).toEqual(['2026-12-10', '2027-01-14']);
  });

  it('recognises a changed payment by its new amount, up to a tenth out, only when there’s a usual one', () => {
    const change = { due: '2026-12-10', date: '2026-12-12', amount: -2000, splits: [] };
    const gym = schedule('Gym', { amount: -1000, query: 'payee = Gym and amount = 10', changes: [change] });
    const paid = (amount: number) => ({ accountId: 'a', date: '2026-12-12', amount, payee: 'Gym', memo: '' });
    expect(recognises(gym, paid(-2200))).toBe(true);
    expect(recognises(gym, paid(-2201))).toBe(false);
    expect(recognises({ ...gym, changes: [{ ...change, amount: null }] }, paid(-2000))).toBe(false);
  });

  it('renames with the first rule that both renames and matches', () => {
    const rule = (id: string, fields: object) =>
      ({
        id,
        enabled: true,
        query: 'payee ~ tesco',
        payee: null,
        memo: null,
        categoryId: null,
        transferAccountId: null,
        sortOrder: 0,
        ...fields,
      }) as never;
    const shop = { accountId: 'a', date: today, amount: -100, payee: 'TESCO 123', memo: '' };
    const rules = [
      rule('memo', { memo: 'Food' }),
      rule('other', { payee: 'Shell', query: 'payee ~ shell' }),
      rule('name', { payee: 'Tesco' }),
    ];
    expect(automate(shop, rules, [])).toMatchObject({ payee: 'Tesco', memo: 'Food' });
  });

  it('gives target dates only up to the day asked for, over many years', () => {
    const rule = { kind: 'custom' as const, dueDate: '2027-03-31', repeat: false, every: 1, unit: 'month' as const };
    expect(targetDates(rule, '2026-12-01', '2026-12-31')).toEqual([]);
    expect(targetDates({ ...rule, kind: 'yearly', repeat: true, unit: 'year' }, '2036-01-01', '2036-12-31')).toEqual(['2036-03-31']);
    expect(targetDates({ ...rule, repeat: true }, '2029-02-01', '2029-04-30')).toEqual(['2029-02-28', '2029-03-31', '2029-04-30']);
  });
});

describe('scenarios', () => {
  const payment = (fields: Partial<ScenarioPayment> = {}): ScenarioPayment => ({
    id: 'p',
    name: 'New',
    amount: -1000,
    date: '2027-02-10',
    frequency: 'monthly',
    until: null,
    categoryId: 'bills',
    recurringId: null,
    fromTarget: false,
    isSalary: false,
    ...fields,
  });
  const targets: CategoryTarget[] = [
    { categoryId: 'bills', month: '2026-12', amount: 100 },
    { categoryId: 'bills', month: '2027-03', amount: 300 },
    { categoryId: 'fun', month: '2027-01', amount: 900 },
  ];
  const laid = (overlay: Partial<ScenarioOverlay>) =>
    applyScenario({ budget: budget({ targets }), recurring: [], matches: [] }, { ...EMPTY_OVERLAY, ...overlay }, today).budget.targets;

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
        .map(({ month, amount }) => `${month} ${amount}`)
        .sort();
    expect(amounts('2027-01')).toEqual(['2026-12 100', '2027-01 200', '2027-02 100', '2027-03 300']);
    // One of its own starts the month after, so there's nothing to go back to.
    expect(amounts('2027-02')).toEqual(['2026-12 100', '2027-01 200', '2027-03 300']);
    expect(amounts(null)).toEqual(['2026-12 100', '2027-01 200']);
    const all = laid({ targets: [{ categoryId: 'bills', until: '2027-02', ...own }] });
    expect(all.filter(({ categoryId }) => categoryId === 'fun')).toEqual([targets[2]]);
  });

  it('stops, replaces and restores each schedule by itself', () => {
    const other = { recurringId: 'other', from: '2027-01-01' };
    const once = stopSchedule({ ...EMPTY_OVERLAY, stopped: [other] }, { id: 'gym', frequency: 'monthly' }, '2027-02');
    const again = stopSchedule(once, { id: 'gym', frequency: 'monthly' }, '2027-03');
    expect(again.stopped).toEqual([other, { recurringId: 'gym', from: '2027-03-01' }]);
    const replaced = savePayment(again, payment({ recurringId: 'gym', date: '2027-04-10' }), schedule('gym'), '2027-04');
    expect(replaced.stopped).toEqual([other, { recurringId: 'gym', from: '2027-04-01' }]);
    expect(restoreSchedule(replaced, 'gym')).toMatchObject({ stopped: [other], payments: [] });
  });

  it('counts only the schedule’s own payments as paying what stands in for it', () => {
    const matches = [
      { recurringId: 'gym', date: '2026-12-01' },
      { recurringId: 'rent', date: '2026-12-02' },
      { recurringId: null, date: '2026-12-03' },
    ];
    const overlay = { ...EMPTY_OVERLAY, payments: [payment({ recurringId: 'gym' }), payment({ id: 'q' })] };
    expect(applyScenario({ budget: budget(), recurring: [], matches }, overlay, today).matches).toEqual([
      ...matches,
      { recurringId: 'scenario:p', date: '2026-12-01' },
    ]);
  });
});

describe('queries', () => {
  const item = { accountId: 'a', date: '2026-12-10', amount: -1000, payee: 'Shop', memo: '', categoryId: null, recurringId: null };
  const names = {
    accounts: new Map([['a', 'Current']]),
    categories: new Map([['food', 'Food']]),
    schedules: new Map([['s', 'Gym']]),
  };
  const matches = (query: string, fields: object = {}) => matchesQueryText(query, { ...item, ...fields }, names);
  const reads = (query: string) => parseQuery(query).ok;

  it('draws the line exactly at the amount', () => {
    expect(['amount < 10', 'amount > 10', 'amount <= 10', 'amount >= 10'].map((query) => matches(query))).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(['amount < 10.01', 'amount > 9.99', 'amount <= 9.99', 'amount >= 10.01'].map((query) => matches(query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('finds what a transfer came with, and says what has no category or schedule', () => {
    expect(matches('payee = Joe', { payee: 'Transfer', originalPayee: 'Joe' })).toBe(true);
    expect(matches('schedule = none')).toBe(true);
    expect(matches('schedule = none', { recurringId: 's' })).toBe(false);
    expect(matches('schedule != none', { recurringId: 's' })).toBe(true);
    expect(matches('schedule != none')).toBe(false);
    expect(matches('category != none')).toBe(false);
    expect(matches('category != none', { categoryId: 'food' })).toBe(true);
    // "None" is only a word when it isn't is or isn't.
    expect(matches('category ~ none')).toBe(false);
    expect(matches('schedule ~ none')).toBe(false);
    // With no category there's no name to look in, not an empty one.
    expect(matches('category ^ ""')).toBe(false);
  });

  it('takes a whole value or none of it', () => {
    expect(['day = 1', 'day = 31', 'month = 2026-10', 'amount = 1,234.5'].map(reads)).toEqual([true, true, true, true]);
    expect(
      [
        'day = 0',
        'day = 123',
        'day = "x1"',
        'day = "1x"',
        'month = 12026-10',
        'month = 2026-101',
        'month = 2026-1a',
        'date = 2026-12-011',
      ].map(reads),
    ).toEqual([false, false, false, false, false, false, false, false]);
    expect(['amount = 12x', 'amount = x12', 'amount = 1.234', 'date = "last 3 weeks ago"', 'date = "last"'].map(reads)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(
      ['date = " last 12 weeks "', 'date = last 12 weeks', 'date = next week', 'date >= tomorrow', 'date = yesterday'].map(reads),
    ).toEqual([true, true, true, true, true]);
  });

  it('points at the order by that a rule can’t have', () => {
    const text = 'set category = x where payee ~ a order by date';
    expect(parseRuleStatement(text)).toMatchObject({ ok: false, error: { start: text.indexOf('order'), end: text.indexOf('order') + 5 } });
  });
});

describe('what the API takes', () => {
  const reads = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

  it('limits a page to 1 to 500', () => {
    expect(['0', '1', '500', '501'].map((limit) => reads(transactionQuerySchema, { limit }))).toEqual([false, true, true, false]);
  });

  it('wants days in order, and no more than it can cover', () => {
    const report = (from: string, to: string) => reads(reportQuerySchema, { from, to });
    expect([report('2026-12-01', '2026-12-01'), report('2026-12-02', '2026-12-01')]).toEqual([true, false]);
    expect([report('2022-01', '2026-12'), report('2021-12', '2026-12')]).toEqual([true, false]);
    const upcoming = (from: string, to: string) => reads(upcomingQuerySchema, { from, to });
    expect([upcoming('2026-12-02', '2026-12-02'), upcoming('2026-12-02', '2026-12-01')]).toEqual([true, false]);
    // Sixty months to the day is one day too many.
    expect(['2030-12-31', '2031-01-01'].map((to) => upcoming('2026-01-01', to))).toEqual([true, false]);
    expect(
      [{}, { from: today, to: today }, { from: today }, { to: today }, { from: today, to: '2026-12-15' }].map((days) =>
        reads(forecastQuerySchema, days),
      ),
    ).toEqual([true, true, false, false, false]);
  });

  it('reads “no category” in a report’s activity', () => {
    const parsed = reportActivityQuerySchema.parse({ from: '2026-12', to: '2026-12', kind: 'spending', categories: 'food,none' });
    expect(parsed.categories).toEqual(['food', null]);
  });

  it('wants both ends of a place in the history, or neither', () => {
    const before = '2026-12-01T00:00:00.000Z';
    expect([{}, { before, beforeId: 'x' }, { before }, { beforeId: 'x' }].map((query) => reads(historyQuerySchema, query))).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('wants parts that add up, and never just one', () => {
    const entry = { accountId: 'a', date: today, amount: -300, payee: 'Shop' };
    const parts = (...amounts: number[]) => amounts.map((amount) => ({ categoryId: 'food', amount }));
    const typed = (...amounts: number[]) => reads(handEntrySchema, { ...entry, splits: parts(...amounts) });
    expect([typed(), typed(-100, -200), typed(-100, -100), typed(-300)]).toEqual([true, true, false, false]);
    const split = (...amounts: number[]) => reads(splitsSchema, { splits: parts(...amounts) });
    expect([split(), split(-300), split(-100, -200)]).toEqual([true, false, true]);
  });

  it('doesn’t take a transfer for a schedule', () => {
    const bill = { name: 'Bill', frequency: 'monthly', query: 'payee = x', amount: -100, anchorDate: today };
    expect([null, 'food', TRANSFER_CATEGORY_ID].map((categoryId) => reads(recurringSchema, { ...bill, categoryId }))).toEqual([
      true,
      true,
      false,
    ]);
    // The payment after the first comes after it.
    expect([today, '2026-12-17'].map((nextDate) => reads(recurringSchema, { ...bill, categoryId: null, nextDate }))).toEqual([false, true]);
  });

  it('takes the # off the front of a tag only', () => {
    expect(normaliseTag(' ##Holiday#2026 ')).toBe('holiday#2026');
  });
});

describe('a Monzo export', () => {
  const header = 'Transaction ID,Date,Type,Name,Amount,Description';
  const row = (date: string, name = ' Shop ') => `t1,${date},Card payment,${name},-1.50,SHOP 1`;

  it('reads any line endings, with or without one at the end', () => {
    for (const end of ['\n', '\r\n', '\r']) {
      const rows = parseMonzoExport([header, row('1/2/2026'), row('02/02/2026')].join(end));
      expect(rows.map(({ date, payee, memo }) => [date, payee, memo])).toEqual([
        ['2026-02-01', 'Shop', ''],
        ['2026-02-02', 'Shop', ''],
      ]);
      expect(parseMonzoExport([header, row('1/2/2026'), ''].join(end))).toHaveLength(1);
    }
  });

  it('wants a whole date', () => {
    for (const date of ['', '/2/2026', '1//2026', '1/2'])
      expect(() => parseMonzoExport(`${header}\n${row(date)}`)).toThrow('Row 2 has no date');
  });
});

describe('auto budget, a day or a penny either way', () => {
  const plan = (input: BudgetInput, schedules: RecurringTransaction[], on: string) =>
    autoBudget({ budget: input, schedules, paid: new Map(), today: on });
  const pay = (anchorDate: string) => schedule('Pay', { isSalary: true, amount: 100000, anchorDate, categoryId: INCOME_CATEGORY_ID });

  it('counts a share given once the next month is under way as already there for the next share', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-11', amount: 12000, kind: 'custom', mode: 'refill', dueDate: '2027-06-10', repeat: false },
    ];
    const input = budget({
      targets,
      assignments: [{ month: '2026-11', categoryId: 'fun', amount: 1000 }],
      transactions: [income(101000, '2026-11-01')],
    });
    // The first pay period runs from 2 December to 4 January, so December's share is given after January has begun.
    const given = plan(input, [pay('2027-01-05')], '2026-12-02').assignments;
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
      plan(input, [pay(next)], today).steps.map(({ reason, amount }) =>
        reason.kind === 'target' ? [reason.date, reason.goal, amount] : [],
      );
    // Thursdays: two gone and three to come in December, though all five are asked for, then the 7th.
    expect(dates('2027-01-08').map(([date]) => date)).toEqual(['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24']);
    const funded = plan({ ...input, transactions: [income(6000)] }, [pay('2027-01-08')], today).steps;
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

describe('the forecast, at its edges', () => {
  const run = (recurring: RecurringTransaction[], fields: Partial<Parameters<typeof forecast>[0]> = {}) =>
    forecast({ today, months: 1, opening: 0, recurring, matches: [], budget: budget(), ...fields });
  const once = (id: string, anchorDate: string, amount: number, fields: Partial<RecurringTransaction> = {}) =>
    schedule(id, { frequency: 'once', anchorDate, amount, ...fields });

  it('isn’t empty at nothing, only below it, and lists only payments as short', () => {
    expect(run([once('Bill', '2026-12-20', -5000)], { opening: 5000 }).firstEmptyDay).toBeNull();
    const { firstEmptyDay, shortPayments } = run([once('Bill', '2026-12-20', -5000), once('Gift', '2026-12-22', 100)]);
    expect(firstEmptyDay).toBe('2026-12-20');
    expect(shortPayments.map(({ name }) => name)).toEqual(['Bill']);
  });

  it('has a trend from two whole months, not one', () => {
    const drain = schedule('Drain', { anchorDate: '2026-12-20', amount: -1000 });
    expect(run([drain], { opening: 90000, months: 1 }).trend).toBeNull();
    expect(run([drain], { opening: 90000, months: 2 }).trend).toEqual({
      from: '2027-01',
      to: '2027-02',
      start: 88000,
      end: 87000,
      perMonth: -1000,
    });
  });

  it('doesn’t make up last month’s missed share with this month’s money', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 9000, kind: 'custom', mode: 'add', dueDate: '2027-02-20', repeat: false },
    ];
    const { events } = run([once('Pay', '2027-01-25', 9000)], { budget: budget({ targets }), months: 1 });
    const saved = events.filter(({ kind }) => kind === 'saving').map(({ date, short, catchUp, amount }) => [date, short, catchUp, amount]);
    expect(saved).toEqual([
      ['2026-12-20', 3000, 0, 0],
      ['2027-01-20', 0, 0, 0],
      ['2027-01-25', 0, 4500, -4500],
    ]);
  });

  it('counts what was spent early once, from the first date still to come, today included', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 1000, kind: 'weekly', mode: 'add', dueDate: '2026-12-17', unit: 'week' },
    ];
    // Two Thursdays gone asked for 2,000, so the other 1,000 is the next one's.
    const input = budget({
      targets,
      assignments: [{ month: '2026-12', categoryId: 'fun', amount: 3000 }],
      transactions: [income(3000), { date: '2026-12-05', amount: -3000, categoryId: 'fun' }],
    });
    for (const on of ['2026-12-16', '2026-12-17']) {
      const { events } = run([], { budget: input, today: on, months: 0 });
      expect(events.map(({ date, alreadySpent, short }) => [date, alreadySpent, short])).toEqual([
        ['2026-12-17', 1000, 0],
        ['2026-12-24', 0, 1000],
        ['2026-12-31', 0, 1000],
      ]);
    }
  });

  it('has a day gone by as it ended, with that day’s own money in it', () => {
    const [december] = run([once('Pay', today, 9000)], {
      opening: 1000,
      recent: [{ date: '2026-12-15', amount: -5000 }],
      months: 0,
    }).months;
    expect(december?.lowest).toMatchObject({ date: '2026-12-15', balance: 1000 });
  });

  it('shows this month’s days gone by less what’s set aside now', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-10', amount: 60000, kind: 'custom', mode: 'add', dueDate: '2027-06-05', repeat: false },
    ];
    const input = budget({
      targets,
      assignments: [
        { month: '2026-11', categoryId: 'fun', amount: 1000 },
        { month: '2026-12', categoryId: 'fun', amount: 2000 },
      ],
      transactions: [income(3000, '2026-11-01'), income(8000, '2026-12-10')],
    });
    const recent = [{ date: '2026-12-10', amount: 8000 }];
    const [december] = run([], { budget: input, opening: 11000, recent, months: 0 }).months;
    // 3,000 on hand before the 10th, all of it set aside.
    expect(december?.lowest).toMatchObject({ date: '2026-12-01', balance: 0, setAside: 3000 });
  });
});

describe('pay, bills and targets', () => {
  it('goes by your pay alone for the pay period, the latest of it', () => {
    const bill = schedule('Bill', { amount: -100, anchorDate: '2026-12-10' });
    expect(payPeriod([bill], today)).toEqual({ from: '2026-12-01', to: '2026-12-31', fromPay: false });
    const pays = ['2026-12-11', '2026-12-04'].map((anchorDate) => schedule(anchorDate, { isSalary: true, frequency: 'once', anchorDate }));
    expect(payPeriod(pays, today).from).toBe('2026-12-11');
  });

  it('is never short with nothing left to pay, even overspent', () => {
    expect(billsShort([], -500)).toBe(0);
    expect(billsShort([{ recurringId: 'a', name: 'a', date: today, amount: -300, status: 'due' }], -500)).toBe(800);
  });

  it('settles a payment on the last of its days of grace, and one that ends on the day asked for', () => {
    const monthly = schedule('Bill', { anchorDate: '2026-12-10', amount: -100 });
    expect(isPaid(monthly, '2026-12-10', ['2026-12-17'])).toBe(true);
    expect(isPaid(monthly, '2026-12-10', ['2026-12-18'])).toBe(false);
  });

  it('refuses to fit a split whose first part would come to nothing, or turn round', () => {
    const parts = (...amounts: number[]) => amounts.map((amount, index) => ({ categoryId: `c${index}`, amount }));
    expect(fitSplits(parts(-300, -200), -250)).toEqual(parts(-50, -200));
    expect(fitSplits(parts(-300, -200), -200)).toBeNull();
    expect(fitSplits(parts(-300, -200), -100)).toBeNull();
    expect(fitSplits(parts(300, 200), 200)).toBeNull();
    expect(fitSplits(parts(300, 200), 100)).toBeNull();
  });

  it('counts back from a target’s date to before it', () => {
    const rule = { kind: 'monthly' as const, dueDate: '2030-06-10', repeat: true, every: 1, unit: 'month' as const };
    expect(targetDates(rule, '2026-01-01', '2026-02-28')).toEqual(['2026-01-10', '2026-02-10']);
  });

  it('saves for each time a longer target comes round from when it last did', () => {
    const asks = (target: Partial<CategoryTarget>, assigned: Record<string, number>, month: string) => {
      const input = budget({
        targets: [{ categoryId: 'fun', month: '2025-01', amount: 1000, kind: 'custom', mode: 'add', repeat: true, ...target }],
        assignments: Object.entries(assigned).map(([each, amount]) => ({ month: each, categoryId: 'fun', amount })),
      });
      return computeBudget(input, month).groups[0]?.categories.find(({ id }) => id === 'fun')?.target;
    };
    // Due on 16 December, then 24 February: what December had went on the one before.
    const weeks = { dueDate: '2026-10-07', every: 10, unit: 'week' as const };
    expect(asks(weeks, { '2026-11': 500, '2026-12': 500 }, '2027-01')).toBe(500);
    expect(asks(weeks, { '2027-01': 400 }, '2027-02')).toBe(600);
    const days = { dueDate: '2026-10-07', every: 70, unit: 'day' as const };
    expect(asks(days, { '2026-11': 500, '2026-12': 500 }, '2027-01')).toBe(500);
    // Due on 10 September, then 10 December.
    const months = { dueDate: '2025-03-10', every: 3, unit: 'month' as const };
    expect(asks(months, { '2026-08': 900 }, '2026-11')).toBe(500);
    expect(asks(months, { '2026-10': 400 }, '2026-11')).toBe(300);
  });

  it('counts next month’s leftover only for a daily or weekly refill nothing was spent from', () => {
    const weekly = { amount: 1, kind: 'weekly', dueDate: '2026-12-17', repeat: true, every: 1, unit: 'week' } as const;
    const counts = (mode: 'refill' | 'add', month: string, spent = false) => leftoverCounts({ ...weekly, mode }, month, '2026-12', spent);
    expect([counts('refill', '2027-01'), counts('refill', '2027-01', true), counts('refill', '2027-02'), counts('add', '2027-01')]).toEqual(
      [true, false, false, false],
    );
  });
});

describe('scenarios, category by category', () => {
  const payment = (fields: Partial<ScenarioPayment>): ScenarioPayment => ({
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
  const own = { kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' } as const;

  it('replaces the budget’s own targets from its month to its last, and not another category’s there', () => {
    const targets = [
      { categoryId: 'bills', month: '2027-02', amount: 200 },
      { categoryId: 'fun', month: '2027-04', amount: 400 },
    ];
    const overlay = { ...EMPTY_OVERLAY, targets: [{ categoryId: 'bills', month: '2027-01', until: '2027-03', amount: 900, ...own }] };
    const laid = applyScenario({ budget: budget({ targets }), recurring: [], matches: [] }, overlay, today).budget.targets;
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
    const overlay = { ...EMPTY_OVERLAY, snoozes: [{ categoryId: 'fun', month: '2027-01', snoozed: false }] };
    const applied = applyScenario({ budget: budget({ snoozes }), recurring: [], matches: [] }, overlay, today);
    expect(applied.budget.snoozes).toEqual(snoozes.slice(1));
    const both = setScenarioSnooze(overlay, budget({ snoozes }), 'bills', '2027-01', false);
    expect(both.snoozes).toEqual([...overlay.snoozes, { categoryId: 'bills', month: '2027-01', snoozed: false }]);
    expect(
      scenarioTargetIn(
        { ...EMPTY_OVERLAY, targets: [{ categoryId: 'fun', month: '2027-01', until: null, amount: 1, ...own }] },
        'bills',
        '2027-01',
      ),
    ).toBeNull();
  });

  it('gives only payments out a category of their own beside its target', () => {
    const targets = [{ categoryId: 'fun', month: '2027-01', amount: 500 }];
    const base = { budget: budget({ targets }), recurring: [] as RecurringTransaction[], matches: [] };
    const categoryOf = (fields: Partial<ScenarioPayment>) =>
      applyScenario(base, { ...EMPTY_OVERLAY, payments: [payment(fields)] }, today).recurring[0]?.categoryId;
    expect(categoryOf({})).toBe('scenario:p');
    expect(categoryOf({ amount: 1000 })).toBe('fun');
    expect(categoryOf({ categoryId: 'gone' })).toBeNull();
    expect(categoryOf({ categoryId: INCOME_CATEGORY_ID, amount: 1000 })).toBe(INCOME_CATEGORY_ID);
  });

  it('asks only for a longer target’s share, whatever is paid from it', () => {
    const targets: CategoryTarget[] = [
      { categoryId: 'fun', month: '2026-12', amount: 12000, kind: 'yearly', mode: 'add', dueDate: '2027-11-15', unit: 'year' },
    ];
    const recurring = [schedule('Bill', { categoryId: 'fun', amount: -9000, anchorDate: '2026-12-10' })];
    const cell = scenarioMonth({ budget: budget({ targets }), recurring }, EMPTY_OVERLAY, '2026-12', today).cells.get('fun');
    expect(cell).toMatchObject({ target: 1000, payments: 9000, need: 1000 });
  });

  it('stops a four-weekly schedule from the start of the month its replacement comes in', () => {
    const saved = savePayment(EMPTY_OVERLAY, payment({ recurringId: 'gym' }), schedule('gym', { frequency: 'every 4 weeks' }), null);
    expect(saved.stopped).toEqual([{ recurringId: 'gym', from: '2027-01-01' }]);
  });
});

describe('queries, at their edges', () => {
  it('takes the latest of several first days', () => {
    expect(dateBounds('date >= 2026-12-01 and date >= 2026-12-10 and date <= 2026-12-31 and date <= 2026-12-20')).toEqual({
      from: '2026-12-10',
      to: '2026-12-20',
    });
  });

  it('writes one for payments like some seen, from the smallest to the largest, whichever way they go', () => {
    expect(similarPayments(' Shop ', [-2000, -1000])).toBe('payee ~~ Shop and direction = out and amount >= 9.00 and amount <= 22.00');
    expect(similarPayments(' ', [1000])).toBe('direction = in and amount >= 9.00 and amount <= 11.00');
  });

  it('counts only up to three figures in a relative date', () => {
    expect([parseQuery('date = last 999 days').ok, parseQuery('date = last 1000 days').ok]).toEqual([true, false]);
  });
});

describe('what the API takes for schedules and pending payments', () => {
  const reads = (schema: { safeParse: (value: unknown) => { success: boolean } }, value: unknown) => schema.safeParse(value).success;

  it('wants each part of a payment to be something, going its way', () => {
    const change = (...amounts: number[]) =>
      reads(paymentChangeSchema, {
        date: today,
        amount: amounts.reduce((total, amount) => total + amount, 0),
        splits: amounts.map((amount) => ({ categoryId: 'fun', amount })),
      });
    expect([change(-100, -200), change(100, 200), change(-100, 0), change(100, 0), change(-300, 100), change(300, -100)]).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('wants the transfer category with an account, and only then', () => {
    const pending = (categoryId: string | null, transferAccountId: string | null) =>
      reads(pendingCategorySchema, { categoryId, transferAccountId });
    expect([
      pending(null, null),
      pending('fun', null),
      pending(TRANSFER_CATEGORY_ID, 'pot'),
      pending('fun', 'pot'),
      pending(null, 'pot'),
    ]).toEqual([true, true, true, false, false]);
  });

  it('reads how often something repeats whole', () => {
    const often = (frequency: string) => reads(updateRecurringSchema, { frequency });
    expect([often('every 6 weeks'), often('every 6 weeks more'), often('not every 6 weeks'), often('every 0 weeks')]).toEqual([
      true,
      false,
      false,
      false,
    ]);
    // Once needs its date.
    expect([
      reads(updateRecurringSchema, { frequency: 'once' }),
      reads(updateRecurringSchema, { frequency: 'once', anchorDate: today }),
    ]).toEqual([false, true]);
  });
});
