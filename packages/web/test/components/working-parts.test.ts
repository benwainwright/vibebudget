import { type Account, type Transaction, TRANSFER_CATEGORY_ID } from '@budget/core';
import type { KeyboardEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { balanceReason } from '#src/components/domain/forecast/BudgetBalance/balance-text.ts';
import { summarise } from '#src/components/features/budget/CategorySummary/summarise.ts';
import { pounds } from '#src/components/features/forecast/ForecastCharts/chart-style.ts';
import { scale } from '#src/components/features/forecast/ForecastCharts/scale.ts';
import { joinSuggestion } from '#src/components/domain/rules/QueryInput/join-suggestion.ts';
import { suggest, isDateField } from '#src/components/domain/rules/QueryInput/suggest.ts';
import { suggestionKeys } from '#src/components/domain/rules/QueryInput/suggestion-keys.ts';
import { GRAMMARS } from '#src/components/domain/rules/QueryText/grammars.ts';
import { pieces } from '#src/components/domain/rules/QueryText/pieces.ts';
import {
  draggedOver,
  droppedOn,
  fillShown,
  steppedBy,
} from '#src/components/core/Sortable/lanes.ts';
import { movedBy, reordered } from '#src/components/core/Sortable/reorder.ts';
import { describeProgress } from '#src/components/features/budget/TargetProgressBar/describe-progress.ts';
import { deleteWarning } from '#src/components/domain/transactions/TransactionRow/delete-warning.ts';
import { transferTargets } from '#src/components/domain/transactions/TransactionRow/transfer-targets.ts';
import {
  listOrder,
  orderedBy,
} from '#src/components/domain/transactions/TransactionTable/list-order.ts';
import {
  collapseTransfers,
  entryTransactions,
} from '#src/components/features/transactions/TransfersRow/transfer-groups.ts';
import { line, MONTHLY } from '#test/support/budget-lines.ts';

const lanes = [
  { id: 'Bills', items: ['rent', 'power'] },
  { id: 'Fun', items: ['games', 'trips'] },
];

const itemsOf = (result: typeof lanes | null) => result?.map(({ items }) => items);

const dropped = (over: string | null) =>
  reordered(['a', 'b', 'c'], {
    active: { id: 'a' },
    over: over === null ? null : { id: over },
  } as unknown as Parameters<typeof reordered>[1]);

describe('moving items between lists', () => {
  it('steps within its list, then into the next at the nearer end', () => {
    expect(itemsOf(steppedBy({ lanes, item: 'rent', by: 1 }))).toEqual([
      ['power', 'rent'],
      ['games', 'trips'],
    ]);
    expect(itemsOf(steppedBy({ lanes, item: 'power', by: 1 }))).toEqual([
      ['rent'],
      ['power', 'games', 'trips'],
    ]);
    expect(itemsOf(steppedBy({ lanes, item: 'games', by: -1 }))).toEqual([
      ['rent', 'power', 'games'],
      ['trips'],
    ]);
    expect(steppedBy({ lanes, item: 'rent', by: -1 })).toBeNull();
    expect(steppedBy({ lanes, item: 'trips', by: 1 })).toBeNull();
  });

  it('takes the place of what it’s dragged over, or goes last in a list', () => {
    expect(itemsOf(draggedOver({ lanes, item: 'rent', over: 'trips' }))).toEqual([
      ['power'],
      ['games', 'rent', 'trips'],
    ]);
    expect(itemsOf(draggedOver({ lanes, item: 'rent', over: 'Fun' }))).toEqual([
      ['power'],
      ['games', 'trips', 'rent'],
    ]);
    for (const over of ['power', 'Bills', 'gone', null]) {
      expect(draggedOver({ lanes, item: 'rent', over })).toEqual(lanes);
    }
  });

  it('is dropped only within one list', () => {
    expect(itemsOf(droppedOn({ lanes, item: 'rent', over: 'power' }))).toEqual([
      ['power', 'rent'],
      ['games', 'trips'],
    ]);
    expect(droppedOn({ lanes, item: 'rent', over: 'games' })).toEqual(lanes);
  });

  it('keeps the place of what isn’t shown', () => {
    expect(fillShown(['a', 'hidden', 'b', 'c'], ['c', 'a', 'b'])).toEqual([
      'c',
      'hidden',
      'a',
      'b',
    ]);
  });

  it('reorders one list', () => {
    expect(dropped('c')).toEqual(['b', 'c', 'a']);
    expect(dropped('a')).toEqual(['a', 'b', 'c']);
    expect(dropped(null)).toEqual(['a', 'b', 'c']);
    expect(movedBy({ ids: ['a', 'b'], id: 'b', by: -1 })).toEqual(['b', 'a']);
    expect(movedBy({ ids: ['a', 'b'], id: 'b', by: 1 })).toBeNull();
    expect(movedBy({ ids: ['a', 'b'], id: 'a', by: -1 })).toBeNull();
  });
});

const transaction = (fields: Partial<Transaction>) =>
  ({
    id: 'one',
    payee: 'Shop',
    date: '2026-12-01',
    source: 'manual',
    categoryId: null,
    transferAccountId: null,
    ...fields,
  }) as Transaction;

const transfer = (id: string, date: string) =>
  transaction({ id, date, categoryId: TRANSFER_CATEGORY_ID });

const accounts = [
  { id: 'main', name: 'Main', closed: false },
  { id: 'cash', name: 'Cash', closed: false },
  { id: 'old', name: 'Old', closed: true },
] as Account[];

const pressColumn = (
  column: 'date' | 'payee',
  current: { sort: 'date' | 'payee'; order: 'asc' | 'desc' },
) => orderedBy({ query: '', column, current });

const order = (query: string, sorted: { sortParam?: string; orderParam?: string } = {}) =>
  listOrder({ query, sortParam: null, orderParam: null, ...sorted });

describe('a list of transactions', () => {
  it('gathers a day’s transfers where the first one was', () => {
    const list = [
      transfer('a', '2026-12-02'),
      transaction({ id: 'b', date: '2026-12-02' }),
      transfer('c', '2026-12-02'),
      transfer('d', '2026-12-01'),
    ];
    const entries = collapseTransfers(list, 'desc');
    expect(entries.map(({ kind }) => kind)).toEqual(['transfers', 'transaction', 'transaction']);
    expect(entries.map((entry) => entryTransactions(entry).map(({ id }) => id))).toEqual([
      ['a', 'c'],
      ['b'],
      ['d'],
    ]);
  });

  it('gives a day’s transfers the balance after the latest of them, whichever way round they are', () => {
    const list = [
      { ...transfer('a', '2026-12-02'), balance: 1 },
      { ...transfer('b', '2026-12-02'), balance: 2 },
    ];
    expect(collapseTransfers(list, 'desc')).toMatchObject([{ balance: 1 }]);
    expect(collapseTransfers(list, 'asc')).toMatchObject([{ balance: 2 }]);
  });

  it('is sorted by the search, then the address, then newest first', () => {
    expect(order('')).toEqual({ sort: 'date', order: 'desc' });
    expect(order('', { sortParam: 'amount' })).toEqual({ sort: 'amount', order: 'asc' });
    expect(order('', { sortParam: 'amount', orderParam: 'desc' })).toEqual({
      sort: 'amount',
      order: 'desc',
    });
    expect(order('', { sortParam: 'date', orderParam: 'asc' })).toEqual({
      sort: 'date',
      order: 'asc',
    });
    expect(order('', { sortParam: 'colour', orderParam: 'sideways' })).toEqual({
      sort: 'date',
      order: 'desc',
    });
    expect(order('order by payee desc', { sortParam: 'amount', orderParam: 'asc' })).toEqual({
      sort: 'payee',
      order: 'desc',
    });
  });

  it('turns round when its own column is pressed again', () => {
    expect(pressColumn('payee', { sort: 'payee', order: 'asc' })).toBe('order by payee desc');
    expect(pressColumn('payee', { sort: 'payee', order: 'desc' })).toMatch(/^order by payee/);
    expect(pressColumn('payee', { sort: 'payee', order: 'desc' })).not.toContain('desc');
    expect(pressColumn('date', { sort: 'payee', order: 'asc' })).toBe('');
    expect(pressColumn('date', { sort: 'date', order: 'desc' })).toContain('order by date');
  });

  it('can be sent to any other open account', () => {
    expect(transferTargets(accounts, 'main').map(({ id }) => id)).toEqual(['cash']);
    expect(transferTargets(accounts, null).map(({ id }) => id)).toEqual(['main', 'cash']);
    expect(transferTargets(undefined, 'main')).toEqual([]);
  });

  it('warns about what goes with one that’s deleted', () => {
    expect(deleteWarning(transaction({}), accounts)).toBe('Delete Shop?');
    expect(deleteWarning(transaction({ payee: '', transferAccountId: 'cash' }), accounts)).toMatch(
      /^Delete this transaction\? Its other side in Cash /,
    );
    expect(deleteWarning(transaction({ source: 'bank' }), undefined)).toContain(
      'It won’t be imported again',
    );
  });
});

describe('adding up chosen categories', () => {
  it('counts each kind of money', () => {
    const chosen = [
      line('rent', {
        assigned: 500,
        activity: -200,
        available: 400,
        surplus: 50,
        target: 1000,
        targetRule: MONTHLY,
        targetFunded: 500,
      }),
      line('games', { assigned: 50, activity: -10, available: 40 }),
    ];
    expect(summarise(chosen)).toEqual({
      leftover: 100,
      assigned: 550,
      activity: -210,
      available: 440,
      toAdd: 500,
      overfunded: 50,
    });
    expect(summarise([line('games')])).toHaveProperty('overfunded', null);
  });
});

describe('charts', () => {
  it('have round steps that cover every value and nothing', () => {
    expect(scale([0, 450], 1)).toEqual({ ticks: [0, 100, 200, 300, 400, 500], domain: [0, 500] });
    expect(scale([-150, 300], 1)).toEqual({
      ticks: [-200, -100, 0, 100, 200, 300],
      domain: [-200, 300],
    });
    expect(scale([], 100)).toEqual({ ticks: [0, 100], domain: [0, 100] });
  });

  it('label whole pounds', () => {
    expect(pounds(12_345)).toBe('£123');
    expect(pounds(12_350)).toBe('£124');
  });
});

const yearly = { ...MONTHLY, kind: 'yearly', unit: 'year', every: 1 } as typeof MONTHLY;

const progress = (saved: number) =>
  describeProgress(yearly, { saved, total: 1000, due: 500, steps: 1, step: 1 });

describe('how far a target has got', () => {
  it('is behind only when less is saved than is due', () => {
    expect(progress(500).className).not.toBe(progress(499).className);
    expect(progress(1000).className).not.toBe(progress(500).className);
    expect(progress(499)).toMatchObject({
      share: 0.499,
      shown: 499,
      summary: '£4.99 of £10.00 found. £5.00 by the end of this month.',
    });
    expect(progress(1200)).toMatchObject({ share: 1, shown: 1000 });
    expect(progress(-50)).toMatchObject({ share: 0, shown: 0 });
  });
});

type Funding = Parameters<typeof balanceReason>[0];

const reason = (perMonth: number, names: string[] = []) =>
  balanceReason({
    to: '2027-12-31',
    trend: { perMonth },
    gaps: names.map((name) => ({ kind: 'target', name })),
  } as unknown as Funding);

describe('why a budget balances or doesn’t', () => {
  it('is whether everything’s funded, then the trend', () => {
    expect(reason(0)).toMatch(/is funded, up to .*, and the lowest .* is holding steady\.$/);
    expect(reason(1000)).toMatch(/, and the lowest .* is growing by about £10 a month\.$/);
    expect(reason(-1000)).toMatch(/, but the lowest .* is falling by about £10 a month\.$/);
  });

  it('counts each thing that isn’t funded once', () => {
    expect(reason(0, ['Rent', 'Rent'])).toMatch(
      /^1 target or payment isn’t fully funded in the next \d+ months\.$/,
    );
    expect(reason(1000, ['Rent', 'Car'])).toMatch(/^2 targets and payments aren’t .* months\.$/);
    expect(reason(-1000, ['Rent'])).toMatch(/months, and the lowest .* is falling/);
  });
});

const completing = (text: string, values: string[] = []) => {
  const completion = GRAMMARS.search.complete(text, text.length);
  return {
    completion,
    suggestions: suggest(completion, () => values),
    labels: suggest(completion, () => values).map(({ label }) => label),
  };
};

const press = (
  key: string,
  showing: { isShowing: boolean; isPicking: boolean; isChosen?: boolean },
) => {
  const actions = {
    step: vi.fn(),
    onAccept: vi.fn(),
    restart: vi.fn(),
    dismiss: vi.fn(),
    onSearch: vi.fn(),
  };
  const event = { key, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  suggestionKeys({ ...actions, isChosen: false, ...showing })(
    event as unknown as KeyboardEvent<HTMLInputElement>,
  );
  const all = Object.entries({
    ...actions,
    preventDefault: event.preventDefault,
    stopPropagation: event.stopPropagation,
  });
  return all.flatMap(([name, call]) => call.mock.calls.map((given: unknown[]) => [name, ...given]));
};

const joined = (text: string) =>
  joinSuggestion({ text, completion: { from: 3, to: 3 }, suggestion: { insert: 'x' } });

describe('suggestions while searching', () => {
  it('match what’s typed so far, but not what’s already complete', () => {
    expect(completing('pay').labels).toEqual(['payee', 'payee.tag']);
    expect(completing('payee = sh', ['Fish', 'Shop', 'Shop', 'Sh', 'Bank']).labels).toEqual([
      'Shop',
      'Fish',
    ]);
  });

  it('quote names with spaces, but leave dates in words as they are', () => {
    expect(completing('payee = co', ['Corner shop']).suggestions[0]?.insert).toBe('"Corner shop"');
    expect(completing('date = la', ['last month']).suggestions[0]?.insert).toBe('last month');
    expect(isDateField('date')).toBe(true);
    expect(isDateField('payee')).toBe(false);
    expect(isDateField(undefined)).toBe(false);
  });

  it('join on with one space', () => {
    expect(joined('abc')).toEqual({ text: 'abc x', cursor: 5 });
    expect(joined('ab ')).toEqual({ text: 'ab x', cursor: 4 });
    expect(joined('ab    c d ')).toEqual({ text: 'ab x c d ', cursor: 4 });
    expect(joined('ab ) c')).toEqual({ text: 'ab x) c', cursor: 4 });
  });

  it('answer to the keyboard only while they show', () => {
    const open = { isShowing: true, isPicking: false };
    const shut = { isShowing: false, isPicking: false };
    expect(press('ArrowDown', open)).toEqual([['step', 1], ['preventDefault']]);
    expect(press('ArrowUp', open)).toEqual([['step', -1], ['preventDefault']]);
    expect(press('ArrowDown', shut)).toEqual([['restart'], ['preventDefault']]);
    expect(press('ArrowUp', shut)).toEqual([]);
    expect(press('ArrowDown', { isShowing: false, isPicking: true })).toEqual([]);
    expect(press('Tab', open)).toEqual([]);
    expect(press('Enter', { ...open, isChosen: true })).toEqual([['onAccept'], ['preventDefault']]);
    expect(press('Enter', open)).toEqual([['onSearch'], ['preventDefault']]);
    expect(press('Tab', shut)).toEqual([]);
    expect(press('Enter', shut)).toEqual([['onSearch'], ['preventDefault']]);
    expect(press('Escape', open)).toEqual([['dismiss'], ['stopPropagation']]);
    expect(press('Escape', { isShowing: false, isPicking: true })).toEqual([
      ['dismiss'],
      ['stopPropagation'],
    ]);
    expect(press('Escape', shut)).toEqual([['dismiss']]);
  });

  it('colour each part of a search, losing none of it', () => {
    const text = 'payee = "Corner shop"  and amount > 5';
    const parts = pieces(text);
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.every((part) => part.text !== '')).toBe(true);
    expect(parts.find((part) => part.text === 'payee')).not.toHaveProperty('role', 'text');
    const rule = 'set category = Food where payee = Shop';
    expect(pieces(rule, true).find((part) => part.text === 'set')?.role).not.toBe(
      pieces(rule).find((part) => part.text.startsWith('set'))?.role,
    );
  });
});
