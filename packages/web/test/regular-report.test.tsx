import type { RecurringSummary } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { listRegularCosts } from '#src/components/features/reports/RegularReport/regular-costs.ts';
import { useRegularReport } from '#src/components/features/reports/RegularReport/useRegularReport.ts';
import { cellsIn } from '#test/support/finding.ts';
import { mockApi, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const TODAY = '2026-12-14';

const series = (name: string, extra: Partial<RecurringSummary> = {}): RecurringSummary => ({
  id: name,
  name,
  frequency: 'monthly',
  categoryId: null,
  query: `payee = ${name}`,
  sortOrder: 0,
  amount: -1000,
  anchorDate: '2026-10-03',
  nextDate: null,
  isSalary: false,
  matched: 3,
  lastDate: '2026-12-03',
  lastAmount: -1000,
  nextDue: '2999-01-03',
  next: null,
  settledByHand: null,
  ...extra,
});

const LIST = [
  series('Netflix', { amount: -1099 }),
  series('Rent', { amount: -95_000 }),
  series('Power', { amount: null, lastAmount: -8000 }),
  series('Insurance', { frequency: 'yearly', amount: -36_000 }),
  series('Wages', { amount: 210_000, isSalary: true }),
  series('Water', { amount: null, lastAmount: null, lastDate: null }),
  series('Sofa', { frequency: 'once', amount: -50_000 }),
  series('Old gym', { nextDue: null }),
];

const names = (list: readonly { name: string }[]) => list.map(({ name }) => name);

describe('working out regular payments', () => {
  const costs = listRegularCosts(LIST, TODAY);

  it('lists what goes out and comes in, the most a year first, leaving out one-offs and what has ended', () => {
    expect(names(costs.out.payments)).toEqual(['Rent', 'Power', 'Insurance', 'Netflix']);
    expect(names(costs.in.payments)).toEqual(['Wages']);
  });

  it('spreads each payment over a month and a year', () => {
    expect(costs.out.payments.at(2)).toMatchObject({ each: 36_000, monthly: 3000, yearly: 36_000, isLastAmount: false });
    expect(costs.out.payments.at(0)).toMatchObject({ each: 95_000, monthly: 95_000, yearly: 1_140_000 });
  });

  it('counts a payment whose amount varies at what was last paid', () => {
    expect(costs.out.payments.at(1)).toMatchObject({ each: 8000, yearly: 96_000, isLastAmount: true });
  });

  it('adds up both ways, and what’s left', () => {
    expect(costs.out).toMatchObject({ yearly: 1_285_188, monthly: 107_099 });
    expect(costs.in).toMatchObject({ yearly: 2_520_000, monthly: 210_000 });
    expect(costs.left).toEqual({ yearly: 1_234_812, monthly: 102_901 });
  });

  it('names the payments it can’t count yet', () => {
    expect(costs.unknown).toEqual(['Water']);
  });
});

const show = (list: unknown) => {
  mockApi({ 'GET /api/accounts': [], 'GET /api/recurring': list });
  renderApp('/reports?tab=regular');
};

const readCells = (table: HTMLElement, testId: string) => cellsIn(within(table).getByTestId(testId)).map((cell) => cell.textContent);

describe('the Regular payments report', () => {
  it('shows what each payment costs a month and a year, with totals', async () => {
    show(LIST);
    const table = await screen.findByRole('table', { name: 'Regular payments by cost' });
    expect(readCells(table, 'regular-Rent')).toEqual(['RentMonthly', '£950.00', '£950.00', '£11,400.00']);
    expect(readCells(table, 'regular-Power')).toEqual(['PowerMonthly, at the last amount', '£80.00', '£80.00', '£960.00']);
    expect(readCells(table, 'regular-group-Going out')).toEqual(['Going out', '', '£1,070.99', '£12,851.88']);
    expect(readCells(table, 'regular-group-Coming in')).toEqual(['Coming in', '', '£2,100.00', '£25,200.00']);
    expect(readCells(table, 'regular-left')).toEqual(['Left over', '', '£1,029.01', '£12,348.12']);
    expect(screen.getByText('Not counted, as nothing has been paid yet: Water.')).toBeInTheDocument();
  });

  it('leaves out a way that has no payments, and the note when everything is counted', async () => {
    show([series('Rent')]);
    const table = await screen.findByRole('table', { name: 'Regular payments by cost' });
    expect(within(table).queryByText('Coming in')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Not counted/)).not.toBeInTheDocument();
  });

  it('leads to Scheduled payments when there are none', async () => {
    show([series('Sofa', { frequency: 'once' })]);
    expect(await screen.findByText(/^Bills, wages and other payments that repeat/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Scheduled payments' })).toHaveAttribute('href', '/settings/scheduled');
  });

  it('says when it couldn’t load', async () => {
    show({ status: 400, body: { error: 'Database asleep' } });
    expect(await screen.findByText('Couldn’t load your scheduled payments')).toBeInTheDocument();
  });
});

describe('useRegularReport', () => {
  it('has nothing to show until the payments load', async () => {
    const hook = runHook(useRegularReport, { path: '/', routes: { 'GET /api/recurring': LIST } });
    expect(hook.current()).toMatchObject({ isLoading: true, isAny: false });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isLoading: false, isAny: true, error: null });
    });
  });
});
