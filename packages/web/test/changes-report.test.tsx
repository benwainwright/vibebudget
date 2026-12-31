import type { SpendingReport } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { formatDate } from '#src/lib/format.ts';
import { compareSpending } from '#src/pages/ReportsPage/ChangesTable/changes.ts';
import { useChangesTable } from '#src/pages/ReportsPage/ChangesTable/useChangesTable.ts';
import { cellsIn } from '#test/support/finding.ts';
import { closeDialog, mockApi, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const row = (categoryId: string | null, ...amounts: number[]) => ({
  categoryId,
  amounts,
  total: amounts.reduce((total, amount) => total + amount, 0),
});

const group = { id: 'bills', name: 'Bills', sortOrder: 0 };

const categories = ['Rent', 'Food', 'Fun', 'Power'].map((name, sortOrder) => ({
  id: name.toLowerCase(),
  name,
  groupId: 'bills',
  sortOrder,
}));

const BEFORE: SpendingReport = {
  months: ['2025-10'],
  rows: [row('rent', 100_000), row('food', 20_000), row('fun', 9000)],
  income: [row('income', 200_000)],
};

const CHOSEN: SpendingReport = {
  months: ['2025-11'],
  rows: [row('rent', 100_000), row('food', 26_000), row('power', 5000), row(null, 500)],
  income: [row('income', 210_000)],
};

const NOTHING: SpendingReport = { months: ['2025-10'], rows: [], income: [] };

const summarise = (before: SpendingReport, chosen: SpendingReport) =>
  compareSpending({ before, chosen, groups: [group], categories } as never);

describe('comparing spending', () => {
  it('sorts categories into what went up, went down and stayed the same, the most first', () => {
    const { groups } = summarise(BEFORE, CHOSEN);
    expect(groups.map(({ name, lines }) => [name, lines.map((line) => `${line.name} ${String(line.change)}`)])).toEqual([
      ['Went up', ['Food 6000', 'Power 5000', 'Uncategorised 500']],
      ['Went down', ['Fun -9000']],
      ['Stayed the same', ['Rent 0']],
    ]);
  });

  it('leaves out a kind with nothing in it', () => {
    expect(summarise(BEFORE, BEFORE).groups.map(({ name }) => name)).toEqual(['Stayed the same']);
  });

  it('adds up spending and income', () => {
    const { spent, income } = summarise(BEFORE, CHOSEN);
    expect(spent).toEqual({ before: 129_000, chosen: 131_500, change: 2500 });
    expect(income).toEqual({ before: 200_000, chosen: 210_000, change: 10_000 });
  });

  it('finds the month the records start, when that’s part way through the dates before', () => {
    const months = ['2025-08', '2025-09', '2025-10'];
    const starting = (rows: SpendingReport['rows'], income: SpendingReport['income'] = []) =>
      summarise({ months, rows, income }, CHOSEN).recordsStart;
    expect(starting([row('rent', 0, 0, 100)])).toBe('2025-10');
    expect(starting([row('rent', 0, 0, 100)], [row('income', 0, 5, 0)])).toBe('2025-09');
    expect(starting([row('rent', 100, 0, 0)])).toBeNull();
    expect(starting([])).toBeNull();
  });
});

const routes = ({ before = BEFORE, chosen = CHOSEN }: { before?: unknown; chosen?: unknown } = {}) => ({
  'GET /api/accounts': [],
  'GET /api/categories': { groups: [group], categories },
  'GET /api/reports/spending': ({ query }: { query: URLSearchParams }) => (query.get('from') === '2025-10-01' ? before : chosen),
  'GET /api/reports/spending/activity': [],
});

const AT = '/reports?tab=changes&from=2025-11-01&to=2025-11-30';

const DATES = {
  before: `${formatDate('2025-10-01')} to ${formatDate('2025-10-31')}`,
  chosen: `${formatDate('2025-11-01')} to ${formatDate('2025-11-30')}`,
};

const findTable = () => screen.findByRole('table', { name: 'Changes in spending by category' });

describe('the Changes report', () => {
  it('shows each category before and after, with how much it changed', async () => {
    mockApi(routes());
    renderApp(AT);
    const table = await findTable();
    const cells = (testId: string) => cellsIn(within(table).getByTestId(testId)).map((cell) => cell.textContent);
    expect(screen.getByText(`${DATES.chosen}, compared with ${DATES.before}.`)).toBeInTheDocument();
    expect(cells('change-Food')).toEqual(['Food', '£200.00', '£260.00', '+£60.00']);
    expect(cells('change-Fun')).toEqual(['Fun', '£90.00', '–£0.00', '-£90.00']);
    expect(cells('change-Rent')).toEqual(['Rent', '£1,000.00', '£1,000.00', '–£0.00']);
    expect(cells('change-spent')).toEqual(['Total spent', '£1,290.00', '£1,315.00', '+£25.00']);
    expect(cells('change-income')).toEqual(['Income', '£2,000.00', '£2,100.00', '+£100.00']);
    expect(screen.queryByText(/^Nothing is recorded before/)).not.toBeInTheDocument();
  });

  it('opens what either amount is made of', async () => {
    const api = mockApi(routes());
    const { user } = renderApp(AT);
    const table = await findTable();
    const asked = () => api.sent('GET', '/api/reports/spending/activity').at(-1)?.query.toString();
    await user.click(within(table).getByRole('button', { name: 'Food, before: £200.00' }));
    expect(await screen.findByRole('table', { name: `Food, ${DATES.before}` })).toBeInTheDocument();
    expect(asked()).toBe('from=2025-10-01&to=2025-10-31&kind=spending&categories=food');
    await closeDialog(user);
    await user.click(within(table).getByRole('button', { name: 'Food, these dates: £260.00' }));
    await waitFor(() => {
      expect(asked()).toBe('from=2025-11-01&to=2025-11-30&kind=spending&categories=food');
    });
  });

  it('warns when the records start part way through the dates before', async () => {
    mockApi(routes({ before: { ...BEFORE, months: ['2025-09', '2025-10'], rows: [row('rent', 0, 100)], income: [] } }));
    renderApp(AT);
    expect(await screen.findByText(/^Nothing is recorded before Oct 2025/)).toBeInTheDocument();
  });

  it('says when there’s nothing before to compare with', async () => {
    mockApi(routes({ before: NOTHING }));
    renderApp(AT);
    expect(await screen.findByText(/^Nothing was spent or paid in from/)).toHaveTextContent(DATES.before);
  });

  it('says when nothing was spent in either', async () => {
    mockApi(routes({ before: NOTHING, chosen: NOTHING }));
    renderApp(AT);
    expect(await screen.findByText(/^Nothing was spent or paid in between these dates/)).toBeInTheDocument();
  });

  it('says when it couldn’t load', async () => {
    mockApi(routes({ before: { status: 400, body: { error: 'Database asleep' } } }));
    renderApp(AT);
    expect(await screen.findByText('Couldn’t load your spending')).toBeInTheDocument();
  });
});

describe('useChangesTable', () => {
  it('waits for both sets of dates and the categories', async () => {
    const hook = runHook(useChangesTable, { path: AT, routes: routes() });
    expect(hook.current()).toMatchObject({ isLoading: true, showing: null, opened: null });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isLoading: false, showing: 'changes' });
    });
  });
});
