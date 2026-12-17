import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartScale } from '../src/components/ForecastReport.tsx';
import { mockApi, renderApp } from './harness.tsx';

const day = (date: string, balance: number) => ({ date, balance });
const event = (fields: Record<string, unknown>) => ({
  kind: 'scheduled',
  recurringId: 'r',
  categoryId: null,
  late: false,
  target: null,
  funded: null,
  ...fields,
});
const short = {
  from: '2026-12-30',
  to: '2027-01-31',
  opening: 5000,
  days: [day('2026-12-30', 2000), day('2026-12-31', 1000), day('2027-01-01', -9000), day('2027-01-02', 290000), day('2027-02-01', 290000)],
  events: [
    event({ date: '2026-12-30', name: 'Gym', amount: -3000, late: true, balance: 2000 }),
    event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 }),
    event({ date: '2027-01-01', name: 'Car', amount: -500, kind: 'target', recurringId: null, target: -2000, funded: 500, balance: -9500 }),
    event({ date: '2027-01-01', name: 'Food', amount: -100, kind: 'target', recurringId: null, target: -100, funded: 100, balance: -9600 }),
    event({ date: '2027-01-02', name: 'Pay', amount: 300000, balance: 290000 }),
  ],
  months: [
    { month: '2026-12', opening: 5000, income: 0, bills: -3000, unfunded: 0, closing: 1000, lowest: day('2026-12-31', 1000) },
    { month: '2027-01', opening: 1000, income: 300000, bills: -10500, unfunded: 1500, closing: 290000, lowest: day('2027-01-01', -9500) },
  ],
  lowest: day('2027-01-01', -9500),
  firstShortDay: '2027-01-01',
  shortPayments: [event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 })],
};

describe('forecast report', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('starts as last chosen on this device, for as far ahead as the address says', async () => {
    localStorage.setItem('forecast-targets', 'full');
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/reports?tab=forecast&months=12');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=12&targets=full');
  });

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
    expect(screen.getAllByText('Target')).toHaveLength(2);
    // Only the target that isn't all funded says how much is.
    expect(screen.getByText('£5.00 of £20.00 funded')).toBeInTheDocument();
    const months = screen.getByRole('table', { name: 'Forecast by month' });
    expect(
      within(within(months).getByTestId('month-2027-01'))
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Jan 27', '£10.00', '£3,000.00', '£105.00', '£15.00', '£2,900.00', '-£95.00 1 Jan']);
    expect(within(within(months).getByTestId('month-2026-12')).getAllByRole('cell')[4]).toHaveTextContent('–');

    // Targets can be spent in full instead, which is remembered.
    await user.click(screen.getByText('In full'));
    expect(await screen.findByText('All they ask for, funded or not')).toBeInTheDocument();
    expect(localStorage.getItem('forecast-targets')).toBe('full');

    await user.click(screen.getByText('Next month'));
    expect(await screen.findByText('There’s enough to pay every bill')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 31 Dec 2026, you’d have £10.00.')).toBeInTheDocument();
    expect(screen.getByText(/No scheduled payments in this time/)).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual([
      'months=3&targets=funded',
      'months=3&targets=full',
      'months=1&targets=full',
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
