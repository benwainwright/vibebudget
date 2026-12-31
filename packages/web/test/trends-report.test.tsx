import { addMonths, getCurrentMonth, listMonths } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'bun:test';
import { listFlows, listWorth } from '#src/components/features/reports/TrendsReport/trends.ts';
import { useTrendsReport } from '#src/components/features/reports/TrendsReport/useTrendsReport.ts';
import { formatShortMonth } from '#src/lib/format.ts';
import { cellsIn } from '#test/support/finding.ts';
import { mockApi, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const NOW = getCurrentMonth();
const [BEFORE, LAST] = [addMonths(NOW, -2), addMonths(NOW, -1)];
const MONTHS = listMonths(BEFORE, addMonths(NOW, 1));

const row = (categoryId: string | null, amounts: number[]) => ({ categoryId, amounts, total: 0 });

const SPENDING = {
  months: MONTHS,
  rows: [row('rent', [100_000, 100_000, 100_000, 0]), row(null, [0, 5000, 160_000, 0])],
  income: [row('income', [250_000, 250_000, 250_000, 0])],
};

const BALANCES = {
  months: MONTHS,
  accounts: [
    { accountId: 'current', name: 'Current', balances: [150_000, 295_000, 285_000, 285_000] },
    { accountId: 'loan', name: 'Car loan', balances: [-200_000, -190_000, -180_000, -180_000] },
  ],
};

const routes = (extra: Record<string, unknown> = {}) => ({
  'GET /api/accounts': [],
  'GET /api/reports/spending': SPENDING,
  'GET /api/reports/balances': BALANCES,
  ...extra,
});

const room = (side: number) =>
  function (this: Element) {
    return this.classList.contains('recharts-responsive-container') ? side : 0;
  };

const chart = async (name: string) => {
  const found = await screen.findByRole('group', { name });
  await waitFor(() => {
    expect(found.querySelector('.recharts-cartesian-axis-tick-value')).not.toBeNull();
  });
  return found;
};

const pointAt = (of: HTMLElement, across: number) => {
  fireEvent.mouseMove(of.querySelector('.recharts-wrapper') as Element, { clientX: across, clientY: 100 });
};

describe('working out trends', () => {
  it('adds up what came in and went out each month, leaving out months to come', () => {
    expect(listFlows(SPENDING, NOW)).toEqual([
      { month: BEFORE, income: 250_000, spending: 100_000, left: 150_000 },
      { month: LAST, income: 250_000, spending: 105_000, left: 145_000 },
      { month: NOW, income: 250_000, spending: 260_000, left: -10_000 },
    ]);
  });

  it('adds up what every account held, and how that changed', () => {
    expect(listWorth(BALANCES, NOW)).toEqual([
      { month: BEFORE, worth: -50_000, change: null },
      { month: LAST, worth: 105_000, change: 155_000 },
      { month: NOW, worth: 105_000, change: 0 },
    ]);
  });
});

describe('the Trends report', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(room(800));
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(room(260));
  });

  it('draws what came in and went out, and says how much where you point', async () => {
    mockApi(routes());
    renderApp('/reports?tab=trends');
    const flows = await chart('Money in and out');
    expect(flows.querySelectorAll(':scope .recharts-bar-rectangle path')).toHaveLength(6);
    pointAt(flows, 780);
    await waitFor(() => {
      expect(flows).toHaveTextContent(`${formatShortMonth(NOW)}In£2,500.00Out£2,600.00Left over-£100.00`);
    });
  });

  it('draws net worth at the end of each month, with the change since the month before', async () => {
    mockApi(routes());
    renderApp('/reports?tab=trends');
    const worth = await chart('Net worth');
    pointAt(worth, 780);
    await waitFor(() => {
      expect(worth).toHaveTextContent(`${formatShortMonth(NOW)}Net worth£1,050.00Change£0.00`);
    });
    pointAt(worth, 90);
    await waitFor(() => {
      expect(worth).toHaveTextContent(`${formatShortMonth(BEFORE)}Net worth-£500.00`);
    });
    expect(worth).not.toHaveTextContent('Change£');
  });

  it('lists what each account held', async () => {
    mockApi(routes());
    renderApp('/reports?tab=trends');
    const table = await screen.findByRole('table', { name: 'Balances by account and month' });
    const cells = (testId: string) => cellsIn(within(table).getByTestId(testId)).map((cell) => cell.textContent);
    expect(cells('balance-Current')).toEqual(['Current', '£1,500.00', '£2,950.00', '£2,850.00']);
    expect(cells('balance-Car loan')).toEqual(['Car loan', '-£2,000.00', '-£1,900.00', '-£1,800.00']);
    expect(cells('balance-total')).toEqual(['Net worth', '-£500.00', '£1,050.00', '£1,050.00']);
  });

  it('draws net worth on one side of zero without a line there', async () => {
    mockApi(routes({ 'GET /api/reports/balances': { ...BALANCES, accounts: BALANCES.accounts.slice(0, 1) } }));
    renderApp('/reports?tab=trends');
    const worth = await chart('Net worth');
    expect(worth.querySelector('.recharts-reference-line')).toBeNull();
  });

  it('says when there’s nothing to show', async () => {
    mockApi(
      routes({
        'GET /api/reports/spending': { months: MONTHS, rows: [], income: [] },
        'GET /api/reports/balances': { months: MONTHS, accounts: [] },
      }),
    );
    renderApp('/reports?tab=trends');
    expect(await screen.findByText(/^Nothing was spent or paid in between these dates/)).toBeInTheDocument();
  });

  it('says when it couldn’t load', async () => {
    mockApi(routes({ 'GET /api/reports/balances': { status: 400, body: { error: 'Database asleep' } } }));
    renderApp('/reports?tab=trends');
    expect(await screen.findByText('Couldn’t load your trends')).toBeInTheDocument();
  });
});

describe('useTrendsReport', () => {
  it('waits for both what was spent and what was held', async () => {
    const hook = runHook(useTrendsReport, { path: '/', routes: routes() });
    expect(hook.current()).toMatchObject({ isLoading: true, isAny: false, error: null });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isLoading: false, isAny: true, months: [BEFORE, LAST, NOW] });
    });
    expect(hook.current().flows).toHaveLength(3);
    expect(hook.current().worth).toHaveLength(3);
  });
});
