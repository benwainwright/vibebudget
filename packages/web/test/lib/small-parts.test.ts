import { describeFoundText } from '#src/pages/TransactionsPage/found-text.ts';
import { compareText, type Category, INCOME_CATEGORY_ID, type Account, type Transaction, TRANSFER_CATEGORY_ID } from '@budget/core';
import type { MouseEvent } from 'react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { describeHeadline, describeTriggerText } from '#src/auto-budget/run-text.ts';
import { forgetEverything } from '#src/api/forget-everything.ts';
import { isTokenChange } from '#src/api/token-store.ts';
import type { AutoBudgetRunRecord } from '#src/auto-budget/useAutoBudgetRuns.ts';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { toRule, buildScheduleFrom } from '#src/lib/from-transaction.ts';
import { getCategoryName } from '#src/lib/labels.ts';
import { buildPressableRow } from '#src/lib/pressable-row.ts';
import { buildTableLabel } from '#src/components/core/DataTable/table-parts.tsx';

afterEach(() => {
  document.body.replaceChildren();
});

const presses = ({ target, except, isShift = false }: { target: string; except?: string; isShift?: boolean }) => {
  document.body.innerHTML = `
    <div id="row"><span id="text">Text</span><button><i id="icon"></i></button><em class="menu"><b id="choice"></b></em></div>
    <div id="elsewhere"></div>`;
  const onPress = vi.fn();
  const row = buildPressableRow(onPress, except);
  row.onClick({
    target: document.querySelector(target),
    currentTarget: document.querySelector('#row'),
    shiftKey: isShift,
  } as unknown as MouseEvent<HTMLElement>);
  return onPress.mock.calls.length;
};

const mouseDown = (selector: string, isShift: boolean) => {
  const preventDefault = vi.fn();
  buildPressableRow(vi.fn()).onMouseDown({
    target: document.querySelector(selector),
    shiftKey: isShift,
    preventDefault,
  } as unknown as MouseEvent<HTMLElement>);
  return preventDefault.mock.calls.length;
};

describe('pressing a row', () => {
  it('counts anywhere in it but its controls', () => {
    expect(presses({ target: '#text' })).toBe(1);
    expect(presses({ target: '#row' })).toBe(1);
    expect(presses({ target: '#icon' })).toBe(0);
    expect(presses({ target: '#choice' })).toBe(1);
    expect(presses({ target: '#choice', except: '.menu' })).toBe(0);
    expect(presses({ target: '#icon', except: '.menu' })).toBe(0);
  });

  it('doesn’t count outside it, or while text is selected', () => {
    expect(presses({ target: '#elsewhere' })).toBe(0);
    expect(presses({ target: '#missing' })).toBe(0);
    vi.stubGlobal('getSelection', () => 'some text');
    expect(presses({ target: '#text' })).toBe(0);
    expect(presses({ target: '#text', isShift: true })).toBe(1);
  });

  it('keeps Shift from selecting text, except where you type', () => {
    document.body.innerHTML = '<div id="row"><span></span><input /></div>';
    expect(mouseDown('span', true)).toBe(1);
    expect(mouseDown('span', false)).toBe(0);
    expect(mouseDown('input', true)).toBe(0);
  });

  it('is marked for its styles', () => {
    expect(buildPressableRow(vi.fn())).toHaveProperty('data-pressable', true);
  });
});

describe('a table’s label', () => {
  it('uses the same table each time, so it isn’t drawn again', () => {
    expect(buildTableLabel('Payees')).toBe(buildTableLabel('Payees'));
    expect(buildTableLabel('Payees')).not.toBe(buildTableLabel('Rules'));
  });
});

describe('a category’s name', () => {
  it('is its own, the account’s, or what it stands for', () => {
    const categories = [
      { id: 'food', name: 'Food' },
      { id: 'fun', name: 'Fun' },
    ] as Category[];
    const accounts = [
      { id: 'main', name: 'Main' },
      { id: 'isa', name: 'ISA' },
    ] as Account[];
    const named = (categoryId: string | null) => getCategoryName({ categoryId, categories, accounts });
    expect(named('fun')).toBe('Fun');
    expect(named('gone')).toBe('Unknown category');
    expect(named(null)).toBe('Uncategorised');
    expect(named(INCOME_CATEGORY_ID)).toBe('Ready to Assign');
    expect(named(TRANSFER_CATEGORY_ID)).toBe('Transfer between accounts');
    expect(named(`${TRANSFER_CATEGORY_ID}:isa`)).toBe('Transfer: ISA');
    expect(named(`${TRANSFER_CATEGORY_ID}:gone`)).toBe('Transfer: another account');
  });
});

const transaction = (fields: Partial<Transaction>) =>
  ({ payee: 'ACME', date: '2026-12-01', amount: 100, categoryId: null, transferAccountId: null, ...fields }) as Transaction;

const isSalary = (fields: Partial<Transaction>) => buildScheduleFrom(transaction(fields)).isSalary;

describe('starting from a transaction', () => {
  it('makes a schedule a salary only when it’s money in, for Ready to Assign', () => {
    expect(isSalary({ categoryId: INCOME_CATEGORY_ID })).toBe(true);
    expect(isSalary({ categoryId: INCOME_CATEGORY_ID, amount: -100 })).toBe(false);
    expect(isSalary({ categoryId: 'food' })).toBe(false);
  });

  it('names a rule after the payee, without the spaces around it', () => {
    expect(toRule(transaction({ payee: '  ACME ' }))).toMatchObject({ name: 'ACME', query: 'payee = ACME' });
    expect(toRule(transaction({ payee: '  ' }))).toHaveProperty('name', 'New rule');
  });
});

const run = (fields: object) => ({ status: 'done', outcome: { assigned: 0, steps: [] }, ...fields }) as unknown as AutoBudgetRunRecord;

describe('what an auto budget run says', () => {
  it('is whether it finished, and what it assigned or took back', () => {
    const overfunded = { amount: -300, reason: { kind: 'overfunded' } };
    expect(describeHeadline(run({ status: 'running', outcome: null }))).toBe('Auto budget is running');
    expect(describeHeadline(run({ status: 'failed' }))).toBe('Auto budget didn’t finish');
    expect(describeHeadline(run({ outcome: null }))).toBe('Auto budget didn’t finish');
    expect(describeHeadline(run({ outcome: { assigned: 500, steps: [overfunded] } }))).toBe('Auto budget assigned £5.00');
    expect(describeHeadline(run({ outcome: { assigned: 0, steps: [overfunded, { amount: 900, reason: { kind: 'target' } }] } }))).toBe(
      'Auto budget put £3.00 back in Ready to Assign',
    );
    expect(describeHeadline(run({}))).toBe('Auto budget had nothing to assign');
  });

  it('is what started it', () => {
    expect(describeTriggerText({ kind: 'manual' })).toBe('You pressed Auto budget');
    expect(describeTriggerText({ kind: 'month', month: '2027-01' })).toBe('January 2027 started');
  });
});

const isChange = (key: string | null) => isTokenChange(new StorageEvent('storage', { key }));

describe('what the browser keeps', () => {
  it('is forgotten on signing out, but not what belongs to this device', () => {
    for (const key of ['budget.token', 'budget.last.pots', 'budget.lastAutoBudgetRun', 'budget.theme', 'budget.cached', 'other']) {
      localStorage.setItem(key, 'x');
    }
    forgetEverything();
    expect(Object.keys(localStorage).toSorted(compareText)).toEqual(['budget.cached', 'budget.theme', 'other']);
  });

  it('is a change of session when the token changes, or everything is cleared', () => {
    expect(isChange('budget.token')).toBe(true);
    expect(isChange(null)).toBe(true);
    expect(isChange('budget.cache')).toBe(false);
  });
});

describe('foundText', () => {
  it('says how many a search found, once there are some', () => {
    const found = { isLoading: false, count: 2, hasMore: false, queryText: 'tesco' };
    expect(describeFoundText(found)).toBe('Showing 2 transactions');
    expect(describeFoundText({ ...found, hasMore: true })).toBe('Showing the first 2 transactions');
    expect(describeFoundText({ ...found, count: 1 })).toBe('Showing 1 transaction');
    expect(describeFoundText({ ...found, count: 1, hasMore: true })).toBe('Showing the first 1 transaction');
    expect(describeFoundText({ ...found, isLoading: true })).toBe('');
    expect(describeFoundText({ ...found, count: 0 })).toBe('');
    expect(describeFoundText({ ...found, queryText: '' })).toBe('');
  });
});

describe('findLoadError', () => {
  const error = new Error('Down');

  it('finds what went wrong only where nothing has loaded', () => {
    const loaded = { error: null, isLoadingError: false };
    const stale = { error: new Error('Couldn’t refresh'), isLoadingError: false };
    expect(findLoadError()).toBeNull();
    expect(findLoadError(loaded, stale)).toBeNull();
    expect(findLoadError(stale, { error, isLoadingError: true })).toBe(error);
  });
});
