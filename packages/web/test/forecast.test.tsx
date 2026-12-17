import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartScale } from '../src/components/ForecastReport.tsx';
import { mockApi, renderApp } from './harness.tsx';

const day = (date: string, balance: number) => ({ date, balance });
const event = (fields: Record<string, unknown>) => ({ kind: 'scheduled', recurringId: 'r', categoryId: null, late: false, ...fields });
const short = {
  from: '2026-12-30',
  to: '2027-01-31',
  opening: 5000,
  days: [day('2026-12-30', 2000), day('2026-12-31', 1000), day('2027-01-01', -9000), day('2027-01-02', 290000), day('2027-02-01', 290000)],
  events: [
    event({ date: '2026-12-30', name: 'Gym', amount: -3000, late: true, balance: 2000 }),
    event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 }),
    event({ date: '2027-01-01', name: 'Car', amount: -500, kind: 'target', recurringId: null, balance: -9500 }),
    event({ date: '2027-01-02', name: 'Pay', amount: 300000, balance: 290000 }),
  ],
  months: [
    { month: '2026-12', opening: 5000, income: 0, bills: -3000, spending: -1000, closing: 1000, lowest: day('2026-12-31', 1000) },
    { month: '2027-01', opening: 1000, income: 300000, bills: -10500, spending: -500, closing: 290000, lowest: day('2027-01-01', -9500) },
  ],
  lowest: day('2027-01-01', -9500),
  firstShortDay: '2027-01-01',
  shortPayments: [event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 })],
};

describe('forecast report', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('draws a narrower chart on a phone, so its text stays readable', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/reports?tab=forecast');
    const chart = await screen.findByRole('img', { name: 'Money on hand each day' });
    expect(chart).toHaveAttribute('viewBox', '0 0 400 240');
    expect(within(chart).getByText('Jan 2027')).toBeInTheDocument();
    expect(within(chart).getByText('Feb')).toBeInTheDocument();
  });

  it('says when money runs out, which payments it can’t cover, and how each month goes', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/reports/spending': { months: [], rows: [] },
      'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
        query.get('months') === '3'
          ? short
          : { ...short, firstShortDay: null, shortPayments: [], lowest: day('2026-12-31', 1000), events: [] },
    });
    const { user } = renderApp('/reports?tab=forecast');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 1 Jan 2027, you’d be £95.00 short.')).toBeInTheDocument();
    expect(screen.getByText('Payments that couldn’t be covered: Rent on 1 Jan (£100.00).')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Money on hand each day' })).toBeInTheDocument();
    expect(screen.getByText('Late')).toBeInTheDocument();
    expect(screen.getByText('Target')).toBeInTheDocument();
    const months = screen.getByRole('table', { name: 'Forecast by month' });
    expect(
      within(within(months).getByTestId('month-2027-01'))
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Jan 27', '£10.00', '£3,000.00', '£105.00', '£2,900.00', '-£95.00 1 Jan']);

    // The budget's other spending can be counted too.
    await user.click(screen.getByLabelText('Also count the budget’s other spending'));
    expect(await screen.findByRole('columnheader', { name: 'Other spending' })).toBeInTheDocument();
    expect(screen.getByText(/Months you haven’t budgeted yet repeat this month’s plan/)).toBeInTheDocument();

    await user.click(screen.getByText('Next month'));
    expect(await screen.findByText('There’s enough to pay every bill')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 31 Dec 2026, you’d have £10.00.')).toBeInTheDocument();
    expect(screen.getByText(/No scheduled payments in this time/)).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual([
      'months=3&budget=false',
      'months=3&budget=true',
      'months=1&budget=true',
    ]);
  });

  it('shows why the forecast couldn’t be worked out', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': { status: 500, body: { error: 'Database is down' } },
    });
    renderApp('/reports?tab=forecast');
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
  });

  it('scales a flat or single-day chart without dividing by zero', () => {
    const flat = chartScale([day('2026-12-30', 0)]);
    expect(Number.isFinite(flat.y(0))).toBe(true);
    expect(flat.x(0)).toBe(72);
  });
});
