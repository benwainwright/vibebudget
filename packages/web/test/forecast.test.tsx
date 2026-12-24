import { addMonths, currentMonth, monthRange, toIsoDate } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartScale } from '../src/components/ForecastReport.tsx';
import { mockApi, renderApp } from './harness.tsx';

const day = (date: string, balance: number, setAside = 0) => ({ date, balance, setAside });
const event = (fields: Record<string, unknown>) => ({
  kind: 'scheduled',
  recurringId: 'r',
  categoryId: null,
  late: false,
  target: null,
  funded: null,
  alreadySpent: 0,
  catchUp: 0,
  fromSetAside: 0,
  setAside: 0,
  ...fields,
});
const short = {
  from: '2026-12-30',
  to: '2027-01-31',
  opening: 5000,
  setAside: 0,
  days: [day('2026-12-30', 2000), day('2026-12-31', 1000), day('2027-01-01', -9000), day('2027-01-02', 290000), day('2027-02-01', 290000)],
  events: [
    event({ date: '2026-12-30', name: 'Gym', amount: -3000, late: true, balance: 2000 }),
    event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 }),
    event({ date: '2027-01-01', name: 'Car', amount: -500, kind: 'target', recurringId: null, target: -2000, funded: 500, balance: -9500 }),
    event({ date: '2027-01-01', name: 'Food', amount: -100, kind: 'target', recurringId: null, target: -100, funded: 100, balance: -9600 }),
    event({ date: '2027-01-02', name: 'Pay', amount: 300000, balance: 290000 }),
  ],
  months: [
    {
      month: '2026-12',
      opening: 5000,
      income: 0,
      bills: -3000,
      unfunded: 0,
      closing: 1000,
      setAside: 0,
      lowest: day('2026-12-31', 1000),
      growth: 400,
    },
    {
      month: '2027-01',
      opening: 1000,
      income: 300000,
      bills: -10500,
      unfunded: 1500,
      closing: 290000,
      setAside: 0,
      lowest: day('2027-01-01', -9500),
      growth: -10500,
    },
  ],
  lowest: day('2027-01-01', -9500),
  previousLowest: day('2026-11-28', 600),
  firstShortDay: '2027-01-01',
  firstEmptyDay: '2027-01-01',
  shortPayments: [event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000 })],
};

const pick = async (user: ReturnType<typeof renderApp>['user'], label: string) => {
  await user.click(screen.getByLabelText('Dates shown'));
  await user.click(await screen.findByText(label, { selector: '.ant-select-item-option-content' }));
};

const onPhone = () => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

describe('forecast report', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('starts as last chosen on this device, for as far ahead as the address says', async () => {
    localStorage.setItem('forecast-targets', 'full');
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/reports?tab=forecast&months=6');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=6&targets=full');
  });

  it('draws a narrower chart on a phone, so its text stays readable', async () => {
    onPhone();
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/reports?tab=forecast');
    const chart = await screen.findByRole('img', { name: 'Money on hand each day' });
    expect(chart).toHaveAttribute('viewBox', '0 0 400 240');
    expect(within(chart).getByText('Jan 2027')).toBeInTheDocument();
    expect(within(chart).getByText('Feb')).toBeInTheDocument();
    // Whole pounds over the buffer's bars.
    expect(within(screen.getByRole('img', { name: 'Buffer built each month' })).getByTestId('buffer-2027-01')).toHaveTextContent('-£105');
  });

  it('says when money runs out, which payments it can’t cover, and how each month goes', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/reports/spending': { months: [], rows: [], income: [] },
      'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
        query.get('months') === '12'
          ? short
          : {
              ...short,
              firstShortDay: null,
              firstEmptyDay: null,
              shortPayments: [],
              lowest: day('2026-12-31', 1000),
              events: [],
              // Last month isn't known, so only January says how much buffer it builds.
              previousLowest: null,
              months: short.months.map((month) => (month.month === '2026-12' ? { ...month, growth: null } : month)),
            },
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
    ).toEqual(['Jan 27', '£10.00', '£3,000.00', '£105.00', '£15.00', '£2,900.00', '–', '-£95.00 1 Jan', '-£105.00']);
    expect(within(within(months).getByTestId('month-2026-12')).getAllByRole('cell')[4]).toHaveTextContent('–');

    // A bar a month for the buffer each builds or loses.
    const buffer = screen.getByRole('img', { name: 'Buffer built each month' });
    expect(within(buffer).getByTestId('buffer-2026-12')).toHaveTextContent('£4.00');
    expect(within(buffer).getByTestId('buffer-2027-01')).toHaveTextContent('-£105.00');
    expect(within(buffer).getByText('Dec 26: buffer up £4.00')).toBeInTheDocument();
    expect(within(buffer).getByText('Jan 27: buffer down £105.00')).toBeInTheDocument();
    expect(screen.getByText(/Before the first, it was £6.00, on 28 Nov/)).toBeInTheDocument();

    // Targets can be spent in full instead, which is remembered.
    await user.click(screen.getByText('In full'));
    expect(await screen.findByText('All they ask for, funded or not')).toBeInTheDocument();
    expect(localStorage.getItem('forecast-targets')).toBe('full');

    await pick(user, 'To the end of next month');
    expect(await screen.findByText('There’s enough to pay every bill')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 31 Dec 2026, you’d have £10.00.')).toBeInTheDocument();
    expect(screen.getByText(/Nothing is expected in or out in this time/)).toBeInTheDocument();
    expect(await screen.findByTestId('buffer-2027-01')).toBeInTheDocument();
    expect(screen.queryByTestId('buffer-2026-12')).not.toBeInTheDocument();
    expect(screen.queryByText(/Before the first/)).not.toBeInTheDocument();
    expect(within(screen.getByTestId('month-2026-12')).getAllByRole('cell')[8]).toHaveTextContent('–');
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual([
      'months=12&targets=funded',
      'months=12&targets=full',
      'months=1&targets=full',
    ]);
  });

  it('leaves out what’s set aside for longer targets, and warns when bills would need it', async () => {
    const rent = event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000, setAside: 40000 });
    const house = event({
      date: '2027-01-02',
      name: 'House',
      amount: -40000,
      kind: 'target',
      target: -40000,
      funded: 40000,
      fromSetAside: 40000,
    });
    const dips = {
      ...short,
      days: [day('2026-12-30', 1000, 40000), day('2027-01-01', -9000, 40000), day('2027-01-02', -9000)],
      events: [rent, { ...house, balance: -9000 }],
      months: short.months.map((month) => (month.month === '2026-12' ? { ...month, setAside: 40000 } : month)),
      lowest: day('2027-01-01', -9000, 40000),
      firstEmptyDay: null,
      shortPayments: [rent],
    };
    const all = { ...dips, firstEmptyDay: '2027-01-02', shortPayments: [rent, { ...house, balance: -9000 }] };
    const fine = { ...dips, firstShortDay: null, shortPayments: [], lowest: day('2026-12-30', 1000, 40000) };
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
        query.get('months') === '12' ? dips : query.get('months') === '6' ? all : fine,
    });
    const { user } = renderApp('/reports?tab=forecast');
    expect(await screen.findByText('You’d need money set aside for longer targets on 1 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 1 Jan 2027, you’d be £90.00 short, with £400.00 set aside.')).toBeInTheDocument();
    expect(screen.getByText('Payments that would use it: Rent on 1 Jan (£100.00).')).toBeInTheDocument();
    expect(screen.getByText('£400.00 more from set aside')).toBeInTheDocument();
    expect(screen.getByText('30 Dec: £10.00, and £400.00 set aside')).toBeInTheDocument();
    expect(within(screen.getByTestId('month-2026-12')).getAllByRole('cell')[6]).toHaveTextContent('£400.00');

    // Once the accounts themselves run out, it says so first, and lists only what nothing is left for.
    await pick(user, 'Next 6 months');
    expect(await screen.findByText('Money runs out on 2 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('You’d be using money set aside for longer targets from 1 Jan 2027.')).toBeInTheDocument();
    expect(screen.getByText('Payments that couldn’t be covered: House on 2 Jan (£400.00).')).toBeInTheDocument();

    await pick(user, 'Next 3 months');
    expect(
      await screen.findByText('At its lowest, on 30 Dec 2026, you’d have £10.00, and £400.00 more set aside for longer targets.'),
    ).toBeInTheDocument();
  });

  it('says when a target is short because of spending, and how much of it that explains', async () => {
    const target = (name: string, funded: number, alreadySpent: number) =>
      event({
        date: '2026-12-30',
        name,
        amount: -funded,
        kind: 'target',
        recurringId: null,
        target: -4000,
        funded,
        alreadySpent,
        balance: 1000,
      });
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        events: [target('Food', 1000, 3000), target('Fun', 0, 1500), target('Gifts', 500, 0)],
        months: short.months.map((month) => (month.month === '2026-12' ? { ...month, unfunded: 10500, alreadySpent: 4500 } : month)),
      },
    });
    renderApp('/reports?tab=forecast');
    expect(await screen.findByTestId('event-Food-2026-12-30')).toHaveTextContent(
      '£10.00 of £40.00 fundedShort because of spending: £30.00 of it is already spent',
    );
    expect(screen.getByTestId('event-Fun-2026-12-30')).toHaveTextContent(
      'Partly short because of spending: £15.00 of the £40.00 missing is already spent',
    );
    expect(screen.getByTestId('event-Gifts-2026-12-30')).not.toHaveTextContent('spending');
    expect(within(screen.getByTestId('month-2026-12')).getAllByRole('cell')[4]).toHaveTextContent('£105.00 £45.00 already spent');
    expect(within(screen.getByTestId('month-2027-01')).getAllByRole('cell')[4]).toHaveTextContent('£15.00');
  });

  it('lists the ledger from what’s in the accounts, less what’s set aside already, with each share put away', async () => {
    const saving = (fields: Record<string, unknown>) =>
      event({ date: '2026-12-30', name: 'Holiday', kind: 'saving', recurringId: null, ...fields });
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        opening: 100000,
        setAside: 40000,
        events: [
          saving({ amount: -2330, target: -2330, funded: 2330, balance: 57670 }),
          saving({ date: '2027-01-02', name: 'Car', amount: 1000, balance: 58670 }),
        ],
      },
    });
    renderApp('/reports?tab=forecast');
    const ledger = await screen.findByRole('table', { name: 'Ledger' });
    expect(
      within(ledger)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual([
      'DatePaymentAmountOn hand',
      '30 DecIn your accounts£1,000.00',
      '30 DecAlready set aside for longer targets-£400.00£600.00',
      '30 DecHoliday Saving-£23.30£576.70',
      '2 Jan 27Car Taken back from saving£10.00£586.70',
    ]);
  });

  it('forecasts any dates you pick, and keeps them in the address', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    const [start, end] = [`${addMonths(currentMonth(), 2)}-01`, `${addMonths(currentMonth(), 4)}-10`];
    const { user } = renderApp(`/reports?tab=forecast&start=${start}&end=${end}`);
    expect(await screen.findByText('Your own dates')).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Ledger' })).toBeInTheDocument();
    const day = `${addMonths(currentMonth(), 3)}-10`;
    const input = screen.getAllByLabelText('From and to')[0] as HTMLElement;
    await user.click(input);
    await user.clear(input);
    await user.type(input, dayjs(day).format('D MMM YYYY'));
    await user.keyboard('{Enter}{Enter}');
    await waitFor(() => expect(api.sent('GET', '/api/reports/forecast')).toHaveLength(2));
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual([
      `from=${start}&to=${end}&targets=funded`,
      `from=${day}&to=${end}&targets=funded`,
    ]);
  });

  it('says where today is on the chart', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, days: [day(toIsoDate(new Date()), 100), ...short.days] } });
    renderApp('/reports?tab=forecast');
    expect(within(await screen.findByRole('img', { name: 'Money on hand each day' })).getByText('Today')).toBeInTheDocument();
  });

  it('leaves out some of the labels when there are too many months to fit', async () => {
    const months = monthRange('2027-01', '2031-12');
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        from: '2027-01-01',
        days: months.flatMap((month) => [day(`${month}-01`, 100), day(`${month}-15`, 100)]),
        months: months.map((month) => ({ ...short.months[0], month })),
      },
    });
    const { unmount } = renderApp('/reports?tab=forecast');
    const buffer = await screen.findByRole('img', { name: 'Buffer built each month' });
    expect(buffer.querySelectorAll('rect')).toHaveLength(60);
    // Every fourth month, from January. The amounts are left to the table.
    expect(within(buffer).getAllByText(/^(Jan 20\d\d|May|Sept)$/)).toHaveLength(15);
    expect(within(buffer).queryByText('£4.00')).not.toBeInTheDocument();
    // It doesn't start today, so it says when it does.
    const chart = screen.getByRole('img', { name: 'Money on hand each day' });
    expect(within(chart).getByText('1 Jan')).toBeInTheDocument();
    expect(within(chart).queryByText('Today')).not.toBeInTheDocument();
    expect(within(chart).getAllByText(/^(Jan 20\d\d|Mar|May|Jul|Sept|Nov)$/).length).toBeGreaterThan(5);
    unmount();

    // Over five years, there's only room for the years on a phone.
    onPhone();
    renderApp('/reports?tab=forecast');
    const narrow = await screen.findByRole('img', { name: 'Money on hand each day' });
    expect(
      within(narrow)
        .getAllByText(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept|Oct|Nov|Dec)/)
        .map((text) => text.textContent),
    ).toEqual(['Jan 2028', 'Jan 2029', 'Jan 2030', 'Jan 2031']);
  });

  it('draws no buffer chart when no month can say how its lowest point moved', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': { ...short, previousLowest: null, months: short.months.map((month) => ({ ...month, growth: null })) },
    });
    renderApp('/reports?tab=forecast');
    expect(await screen.findByRole('img', { name: 'Money on hand each day' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Buffer built each month' })).not.toBeInTheDocument();
  });

  it('draws a buffer that doesn’t move as flat bars', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': { ...short, months: short.months.map((month) => ({ ...month, growth: 0 })) },
    });
    renderApp('/reports?tab=forecast');
    expect(await screen.findByTestId('buffer-2026-12')).toHaveTextContent('£0.00');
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
