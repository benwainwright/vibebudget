import { TRANSACTION_COLUMNS } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tokenStore } from '#src/api/token-store.ts';
import {
  columnStyles,
  tradeWidth,
} from '#src/components/domain/transactions/TransactionTable/column-widths.ts';
import { shownColumns } from '#src/components/domain/transactions/TransactionTable/columns.ts';
import { measuredWidths } from '#src/components/domain/transactions/TransactionTable/measured-widths.ts';
import { formatDate } from '#src/lib/format.ts';
import { signedInPerson } from '#src/lib/signed-in-person.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('the columns shown', () => {
  const all = { hidden: [], hasAccount: true, hasBalance: true };

  it('are all of them in a table, less the hidden ones and those with nothing to say', () => {
    expect(shownColumns({ ...all, layout: 'table' })).toEqual(TRANSACTION_COLUMNS);
    expect(
      shownColumns({
        layout: 'table',
        hidden: ['memo', 'date'],
        hasAccount: false,
        hasBalance: false,
      }),
    ).toEqual(['payee', 'category', 'note', 'amount']);
  });

  it('are a fixed few where there’s no room for a table', () => {
    expect(shownColumns({ ...all, layout: 'two-line', hidden: ['date'] })).toEqual([
      'date',
      'payee',
      'category',
      'amount',
      'balance',
    ]);
    expect(shownColumns({ ...all, layout: 'two-line', hasBalance: false })).toEqual([
      'date',
      'payee',
      'category',
      'amount',
    ]);
    expect(shownColumns({ ...all, layout: 'phone' })).toEqual([
      'payee',
      'amount',
      'category',
      'date',
    ]);
  });
});

const trade = (by: number) =>
  tradeWidth({ widths: { date: 100, payee: 200, memo: 50 }, before: 'date', after: 'payee', by });

describe('column widths', () => {
  it('keep dates and money as they are, and share out the rest of the table', () => {
    const widths = { date: 100, payee: 300, memo: 100, amount: 90 };
    const columns = ['date', 'payee', 'memo', 'amount'] as const;
    expect(columnStyles({ columns, widths, hasMenu: false }).map(({ width }) => width)).toEqual([
      '100px',
      'max(60px, calc((100cqw - 230px) * 0.75))',
      'max(60px, calc((100cqw - 230px) * 0.25))',
      '90px',
    ]);
    expect(columnStyles({ columns, widths, hasMenu: true })[1]?.width).toContain('100cqw - 286px');
  });

  it('are traded between neighbours, neither getting too narrow to use', () => {
    expect(trade(30)).toEqual({ date: 130, payee: 170, memo: 50 });
    expect(trade(-500)).toEqual({ date: 60, payee: 240, memo: 50 });
    expect(trade(500)).toEqual({ date: 240, payee: 60, memo: 50 });
  });
});

describe('who is signed in', () => {
  it('comes from the session, or is nobody', () => {
    expect(signedInPerson()).toBe('');
    tokenStore.set('not-a-session');
    expect(signedInPerson()).toBe('');
    tokenStore.set(
      `a.${btoa(JSON.stringify({ sub: 'ben?>~' }))
        .replaceAll('+', '-')
        .replaceAll('/', '_')}.b`,
    );
    expect(signedInPerson()).toBe('ben?>~');
  });
});

it('leaves this year out of a date', () => {
  vi.useFakeTimers({ now: new Date('2026-12-26T12:00:00Z') });
  expect([formatDate('2026-01-02'), formatDate('2025-12-31')]).toEqual(['2 Jan', '31 Dec 2025']);
});

describe('measuredWidths', () => {
  it('finds nothing to measure outside a table', () => {
    expect(measuredWidths(document.createElement('button'))).toEqual({});
  });
});
