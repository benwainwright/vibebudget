import { addMonths, currentMonth, monthRange } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scale } from '../src/components/ForecastCharts.tsx';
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
  age: null,
  short: 0,
  ...fields,
});
const trend = (perMonth: number, from = '2027-01', to = '2027-12') => ({ from, to, start: 100000, end: 100000 + perMonth * 11, perMonth });
const short = {
  from: '2026-12-30',
  to: '2027-01-31',
  opening: 5000,
  setAside: 0,
  days: [day('2026-12-30', 2000), day('2026-12-31', 1000), day('2027-01-01', -9000), day('2027-01-02', 290000), day('2027-02-01', 290000)],
  events: [
    event({ date: '2026-12-30', name: 'Gym', amount: -3000, late: true, balance: 2000 }),
    event({ date: '2027-01-01', name: 'Rent', amount: -10000, balance: -9000, age: 20, short: 9000 }),
    event({
      date: '2027-01-01',
      name: 'Car',
      amount: -500,
      kind: 'target',
      recurringId: null,
      target: -2000,
      funded: 500,
      balance: -9500,
      age: 1,
    }),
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
  firstShortDay: '2027-01-01',
  firstEmptyDay: '2027-01-01',
  trend: null,
  funding: {
    to: '2027-12-31',
    balances: false,
    gaps: [{ date: '2027-01-01', name: 'Rent', kind: 'scheduled', short: 9000 }],
    trend: trend(500),
  },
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
  // jsdom lays nothing out, so the charts are told how much room they have.
  beforeEach(() => {
    const room = (side: number) =>
      function (this: Element) {
        return this.classList.contains('recharts-responsive-container') ? side : 0;
      };
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(room(800));
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(room(260));
  });
  /** A chart, once it's drawn. */
  const chart = async (name: string) => {
    const found = await screen.findByRole('group', { name });
    await waitFor(() => {
      expect(found.querySelector('.recharts-cartesian-axis-tick-value')).not.toBeNull();
    });
    return found;
  };
  const ticks = (of: HTMLElement, axis: 'xAxis' | 'yAxis') =>
    [...of.querySelectorAll(`.recharts-${axis}-tick-labels .recharts-cartesian-axis-tick-value`)].map((tick) => tick.textContent);
  /** Points at the middle of a chart, `across` it. */
  const pointAt = (of: HTMLElement, across: number) =>
    fireEvent.mouseMove(of.querySelector('.recharts-wrapper') as Element, { clientX: across, clientY: 100 });

  it('starts for as far ahead as the address says', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/forecast?months=6');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=6');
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
              funding: { to: '2027-12-31', balances: true, gaps: [], trend: trend(500) },
              shortPayments: [],
              lowest: day('2026-12-31', 1000),
              events: [],
              // Last month isn't known, so only January says how much buffer it builds.
              months: short.months.map((month) => (month.month === '2026-12' ? { ...month, growth: null } : month)),
            },
    });
    const { user } = renderApp('/forecast');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 1 Jan 2027, you’d be £95.00 short.')).toBeInTheDocument();
    expect(screen.getByText('Payments that couldn’t be covered: Rent on 1 Jan (£100.00).')).toBeInTheDocument();
    expect(screen.getByText('Late')).toBeInTheDocument();
    expect(screen.getAllByText('Target')).toHaveLength(2);
    // Only the target that isn't all funded says how much is.
    expect(screen.getByText('£5.00 of £20.00 funded')).toBeInTheDocument();
    expect(screen.getByTestId('event-Rent-2027-01-01')).toHaveTextContent('£90.00 not funded');
    const months = screen.getByRole('table', { name: 'Forecast by month' });
    expect(
      within(within(months).getByTestId('month-2027-01'))
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['Jan 27', '£10.00', '£3,000.00', '£105.00', '£15.00', '£2,900.00', '–', '-£95.00 1 Jan', '-£105.00']);
    expect(within(within(months).getByTestId('month-2026-12')).getAllByRole('cell')[4]).toHaveTextContent('–');

    await pick(user, 'To the end of next month');
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Every target and payment in the next 12 months is funded, up to 31 Dec 2027, and the lowest you’d have on hand each month is growing by about £5 a month.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('At its lowest in the days shown, on 31 Dec 2026, you’d have £10.00 on hand.')).toBeInTheDocument();
    expect(screen.getByText(/Nothing is expected in or out in this time/)).toBeInTheDocument();
    expect(within(screen.getByTestId('month-2026-12')).getAllByRole('cell')[8]).toHaveTextContent('–');
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual(['months=12', 'months=1']);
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
    const { user } = renderApp('/forecast');
    expect(await screen.findByText('You’d need money set aside for longer targets on 1 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('At its lowest, on 1 Jan 2027, you’d be £90.00 short, with £400.00 set aside.')).toBeInTheDocument();
    expect(screen.getByText('Payments that would use it: Rent on 1 Jan (£100.00).')).toBeInTheDocument();
    expect(screen.getByText('£400.00 more from set aside')).toBeInTheDocument();
    expect(within(screen.getByTestId('month-2026-12')).getAllByRole('cell')[6]).toHaveTextContent('£400.00');

    // Once the accounts themselves run out, it says so first, and lists only what nothing is left for.
    await pick(user, 'Next 6 months');
    expect(await screen.findByText('Money runs out on 2 Jan 2027')).toBeInTheDocument();
    expect(screen.getByText('You’d be using money set aside for longer targets from 1 Jan 2027.')).toBeInTheDocument();
    expect(screen.getByText('Payments that couldn’t be covered: House on 2 Jan (£400.00).')).toBeInTheDocument();

    await pick(user, 'Next 3 months');
    expect(
      await screen.findByText(
        'At its lowest in the days shown, on 30 Dec 2026, you’d have £10.00 on hand, and £400.00 more set aside for longer targets.',
      ),
    ).toBeInTheDocument();
  });

  it('says the budget doesn’t balance when anything in the next year isn’t funded, and lists what', async () => {
    const gap = (date: string, name: string, short: number, kind = 'target') => ({ date, name, kind, short });
    const gaps = [
      gap('2027-04-01', 'Holiday', 4000, 'saving'),
      gap('2027-04-03', 'Food', 2500),
      gap('2027-04-10', 'Food', 1000),
      gap('2027-05-01', 'Holiday', 4500, 'saving'),
      gap('2027-06-01', 'Holiday', 5000, 'saving'),
      ...['Rent', 'Gym', 'Water', 'Phone', 'Gas'].map((name) => gap('2027-06-02', name, 100, 'scheduled')),
    ];
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': { ...short, funding: { to: '2027-12-31', balances: false, gaps, trend: trend(0) } },
    });
    const { user } = renderApp('/forecast');
    const answer = await screen.findByTestId('budget-balance');
    expect(answer).toHaveTextContent('The budget doesn’t balance');
    expect(answer).toHaveTextContent('7 targets and payments aren’t fully funded in the next 12 months.');
    const listed = () =>
      within(answer)
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(listed()).toHaveLength(6);
    expect(listed().slice(0, 3)).toEqual([
      'Holiday (saving): £40.00 short on 1 Apr 2027, and 2 more times',
      'Food: £25.00 short on 3 Apr 2027, and 1 more time',
      'Rent: £1.00 short on 2 Jun 2027',
    ]);
    await user.click(within(answer).getByRole('button', { name: 'Show all 7' }));
    expect(listed()).toHaveLength(7);
    await user.click(within(answer).getByRole('button', { name: 'Show fewer' }));
    expect(listed()).toHaveLength(6);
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
    renderApp('/forecast');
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
          saving({ amount: -2330, target: -2330, funded: 2330, balance: 57670, setAside: 42330, age: 12 }),
          saving({ date: '2027-01-02', name: 'Car', amount: 1000, balance: 58670 }),
        ],
      },
    });
    const { unmount } = renderApp('/forecast');
    const ledger = await screen.findByRole('table', { name: 'Ledger' });
    expect(
      within(ledger)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual([
      'DatePaymentAmountAge of moneyOn handSet aside',
      '30 DecIn your accounts£1,000.00–',
      '30 DecAlready set aside for longer targets-£400.00£600.00£400.00',
      '30 DecHoliday Saving-£23.3012 days£576.70£423.30',
      '2 Jan 27Car Taken back from saving£10.00£586.70–',
    ]);
    unmount();

    // On a phone they go under what they belong to, so every column fits.
    onPhone();
    renderApp('/forecast');
    expect(
      within(await screen.findByRole('table', { name: 'Ledger' }))
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toEqual([
      'DatePaymentAmountOn hand',
      '30 DecIn your accounts£1,000.00',
      '30 DecAlready set aside for longer targets-£400.00£600.00£400.00 aside',
      '30 DecHoliday Saving12 days old-£23.30£576.70£423.30 aside',
      '2 Jan 27Car Taken back from saving£10.00£586.70',
    ]);
  });

  it('forecasts any dates you pick, and keeps them in the address', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    const [start, end] = [`${addMonths(currentMonth(), 2)}-01`, `${addMonths(currentMonth(), 4)}-10`];
    const { user } = renderApp(`/forecast?start=${start}&end=${end}`);
    expect(await screen.findByText('Your own dates')).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Ledger' })).toBeInTheDocument();
    const day = `${addMonths(currentMonth(), 3)}-10`;
    const input = screen.getAllByLabelText('From and to')[0] as HTMLElement;
    await user.click(input);
    await user.clear(input);
    await user.type(input, dayjs(day).format('D MMM YYYY'));
    await user.keyboard('{Enter}{Enter}');
    await waitFor(() => {
      expect(api.sent('GET', '/api/reports/forecast')).toHaveLength(2);
    });
    expect(api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString())).toEqual([
      `from=${start}&to=${end}`,
      `from=${day}&to=${end}`,
    ]);
  });

  it('draws what’s on hand and set aside each day, and says how much where you point', async () => {
    const days = [day('2026-12-30', 2000, 500), day('2026-12-31', 1000, 500), day('2027-01-01', -9000, 700)];
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, days } });
    renderApp('/forecast');
    const balance = await chart('Money on hand and set aside');
    expect(balance.querySelectorAll('.recharts-line-curve, .recharts-area-curve')).toHaveLength(2);
    expect(ticks(balance, 'yAxis')).toEqual(['-£100', '-£50', '£0', '£50']);
    expect(ticks(balance, 'xAxis')).toEqual(['Jan 2027']);
    // It turns red at zero: £20 down from £20, of £110 in all.
    const stop = balance.querySelector('stop') as Element;
    expect(Number(stop.getAttribute('offset'))).toBeCloseTo(2000 / 11000);
    pointAt(balance, 780);
    expect(await within(balance).findByText('1 Jan 2027')).toBeInTheDocument();
    expect(balance).toHaveTextContent('On hand-£90.00Set aside£7.00');
    pointAt(balance, 90);
    expect(await within(balance).findByText('30 Dec 2026')).toBeInTheDocument();
    expect(balance).toHaveTextContent('On hand£20.00Set aside£5.00');
  });

  it('draws on hand in one colour when it’s all above zero, or all below', async () => {
    const line = async (balances: number[]) => {
      mockApi({
        'GET /api/accounts': [],
        'GET /api/reports/forecast': { ...short, days: balances.map((balance, index) => day(`2027-01-0${String(index + 1)}`, balance)) },
      });
      const { unmount } = renderApp('/forecast');
      const stroke = (await chart('Money on hand and set aside')).querySelector('.recharts-area-curve')?.getAttribute('stroke');
      unmount();
      return stroke;
    };
    expect(await line([100, 100])).toBe('#1677ff');
    expect(await line([-100, -200])).toBe('#ff4d4f');
    expect(await line([100, -200])).toBe('url(#on-hand-line)');
  });

  it('says the budget doesn’t balance when only the lowest on hand is falling', async () => {
    const funding = { to: '2027-12-31', balances: false, gaps: [], trend: trend(-3000) };
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, funding } });
    renderApp('/forecast');
    const answer = await screen.findByTestId('budget-balance');
    expect(answer).toHaveTextContent('The budget doesn’t balance');
    expect(answer).toHaveTextContent(
      'is funded, up to 31 Dec 2027, but the lowest you’d have on hand each month is falling by about £30 a month.',
    );
    expect(within(answer).queryByRole('list')).not.toBeInTheDocument();
  });

  it('draws the lowest on hand in each month after this one, with a trendline', async () => {
    const month = (id: string, balance: number) => ({ ...short.months[1], month: id, lowest: day(`${id}-20`, balance) });
    const months = [short.months[0], ...[month('2027-01', 1000), month('2027-02', -9500), month('2027-03', 4000), month('2027-04', 500)]];
    const line = { from: '2027-01', to: '2027-03', start: -3000, end: 0, perMonth: 1500 };
    const show = (fields: Record<string, unknown>) =>
      mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, months, trend: line, ...fields } });
    show({});
    const { unmount } = renderApp('/forecast');
    const lowest = await chart('Lowest on hand each month');
    const bars = () => [...lowest.querySelectorAll('.recharts-bar-rectangle path')].map((bar) => bar.getAttribute('fill'));
    expect(bars().slice(0, 3)).toEqual(['#1677ff', '#ff4d4f', '#1677ff']);
    expect([...lowest.querySelectorAll('.recharts-label-list text')].map((label) => label.textContent)).toEqual([
      '£10',
      '-£95',
      '£40',
      '£5',
    ]);
    expect(lowest.querySelectorAll('.recharts-line-curve')).toHaveLength(1);
    expect(screen.getByText('Trend, up £15 a month')).toBeInTheDocument();
    pointAt(lowest, 330);
    expect(await within(lowest).findByText('Lowest, on 20 Feb 2027')).toBeInTheDocument();
    expect(lowest).toHaveTextContent('Feb 27Lowest, on 20 Feb 2027-£95.00Set aside then£0.00Trend-£15');
    // The last month is only partly shown, so the trend stops before it.
    pointAt(lowest, 780);
    expect(await within(lowest).findByText('Lowest, on 20 Apr 2027')).toBeInTheDocument();
    expect(lowest).toHaveTextContent('Set aside then£0.00');
    expect(lowest).not.toHaveTextContent('Trend-');
    unmount();

    for (const [perMonth, says] of [
      [0, 'Trend, flat'],
      [-2000, 'Trend, down £20 a month'],
    ] as const) {
      show({ trend: { ...line, perMonth } });
      const { unmount: close } = renderApp('/forecast');
      expect(await screen.findByText(says)).toBeInTheDocument();
      close();
    }

    // With nothing after this month there's nothing to draw, and one month has no trend.
    show({ months: months.slice(0, 1), trend: null });
    const { unmount: close } = renderApp('/forecast');
    await chart('Money on hand and set aside');
    expect(screen.queryByRole('group', { name: 'Lowest on hand each month' })).not.toBeInTheDocument();
    close();
    show({ months: months.slice(0, 2), trend: null });
    renderApp('/forecast');
    const one = await chart('Lowest on hand each month');
    expect(one.querySelectorAll('.recharts-bar-rectangle path')).toHaveLength(1);
    expect(screen.queryByText(/^Trend,/)).not.toBeInTheDocument();
  });

  it('draws how old the money for each day’s payments is, with the average over the last 30 days', async () => {
    const paid = (date: string, name: string, amount: number, age: number) => event({ date, name, amount, balance: 0, age });
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        to: '2027-03-31',
        events: [
          ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name) => paid('2026-12-30', name, -100, 10)),
          paid('2027-01-10', 'Rent', -300, 20),
          paid('2027-01-10', 'Food', -100, 40),
          event({ date: '2027-01-11', name: 'Pay', amount: 1000, balance: 0 }),
          paid('2027-03-31', 'Water', -100, 1),
        ],
      },
    });
    renderApp('/forecast');
    const age = await chart('Age of money');
    expect(age.querySelectorAll('.recharts-line-dot')).toHaveLength(3);
    expect(ticks(age, 'yAxis')).toEqual(['0 days', '5 days', '10 days', '15 days', '20 days', '25 days']);
    expect(ticks(age, 'xAxis')).toEqual(['Jan 2027', 'Feb', 'Mar']);
    pointAt(age, 35);
    // Only so many are listed.
    expect(await within(age).findByText('30 Dec 2026: 10 days old')).toBeInTheDocument();
    expect(within(age).getByText('F')).toBeInTheDocument();
    expect(within(age).queryByText('G')).not.toBeInTheDocument();
    expect(within(age).getByText('and 2 more')).toBeInTheDocument();
    // Each pound counts the same.
    pointAt(age, 110);
    expect(await within(age).findByText('10 Jan 2027: 25 days old')).toBeInTheDocument();
    expect(age).toHaveTextContent('Rent20 daysFood40 daysAverage over 30 days: 15 days');
    pointAt(age, 780);
    expect(await within(age).findByText('31 Mar 2027: 1 day old')).toBeInTheDocument();
    expect(age).toHaveTextContent('Average over 30 days: 1 day');
  });

  it('leaves out the age of money when no payment says', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, events: [] } });
    renderApp('/forecast');
    await chart('Lowest on hand each month');
    expect(screen.queryByRole('group', { name: 'Age of money' })).not.toBeInTheDocument();
  });

  it('leaves out some of the labels when there are too many months to fit', async () => {
    const months = monthRange('2027-01', '2031-12');
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        from: '2027-01-01',
        to: '2031-12-31',
        days: months.map((month) => day(`${month}-01`, 100)),
        months: months.map((month) => ({ ...short.months[0], month })),
      },
    });
    const { unmount } = renderApp('/forecast');
    const lowest = await chart('Lowest on hand each month');
    expect(lowest.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(60);
    // Every sixth month, from January, which says the year. The amounts are left to the table.
    expect(ticks(lowest, 'xAxis')).toEqual([2027, 2028, 2029, 2030, 2031].flatMap((year) => [`Jan ${String(year)}`, 'Jul']));
    expect(lowest.querySelector('.recharts-label-list')).toBeNull();
    expect(ticks(await chart('Money on hand and set aside'), 'xAxis')).toHaveLength(10);
    unmount();

    // Over five years, there's only room for the years on a phone.
    onPhone();
    renderApp('/forecast');
    expect(ticks(await chart('Money on hand and set aside'), 'xAxis')).toEqual([
      'Jan 2027',
      'Jan 2028',
      'Jan 2029',
      'Jan 2030',
      'Jan 2031',
    ]);
  });

  it('shows why the forecast couldn’t be worked out', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': { status: 500, body: { error: 'Database is down' } },
    });
    renderApp('/forecast');
    expect(await screen.findByText('Database is down')).toBeInTheDocument();
  });

  it('scales charts to round numbers, even with nothing on them', () => {
    expect(scale([0, 1234567], 100)).toEqual({ ticks: [0, 500000, 1000000, 1500000], domain: [0, 1500000] });
    expect(scale([-900, 400], 100).ticks).toEqual([-1000, -500, 0, 500]);
    expect(scale([950], 1).ticks).toEqual([0, 200, 400, 600, 800, 1000]);
    expect(scale([3600], 1).ticks).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(scale([0], 100)).toEqual({ ticks: [0, 100], domain: [0, 100] });
  });
});
