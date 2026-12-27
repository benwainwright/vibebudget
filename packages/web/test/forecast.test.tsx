import { cellsIn } from '#test/support/finding.ts';
import { formatDate } from '#src/lib/format.ts';
import { addMonths, currentMonth } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import dayjs from 'dayjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp } from './support/harness.tsx';
import { day, event, trend, short, onPhone, target } from './support/forecast.tsx';

const pick = async (user: ReturnType<typeof renderApp>['user'], label: string) => {
  await user.click(screen.getByLabelText('Dates shown'));
  await user.click(await screen.findByText(label, { selector: '.ant-select-item-option-content' }));
};

const gap = ({
  date,
  name,
  short,
  kind = 'target',
}: {
  date: string;
  name: string;
  short: number;
  kind?: string;
}) => ({
  date,
  name,
  kind,
  short,
});

const saving = (fields: Record<string, unknown>) =>
  event({ date: '2026-12-30', name: 'Holiday', kind: 'saving', recurringId: null, ...fields });

const missedShare = (name: string, fields: Record<string, unknown>) =>
  event({
    date: '2027-01-01',
    name,
    amount: 0,
    kind: 'saving',
    target: -4000,
    funded: 0,
    balance: 1000,
    ...fields,
  });

describe('forecast report', () => {
  beforeEach(() => {
    const room = (side: number) =>
      function (this: Element) {
        return this.classList.contains('recharts-responsive-container') ? side : 0;
      };
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(room(800));
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(room(260));
  });

  it('starts for as far ahead as the address says', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    renderApp('/forecast?months=6');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(api.sent('GET', '/api/reports/forecast')[0]?.query.toString()).toBe('months=6');
  });

  it('says it’s working while there’s nothing to show yet', async () => {
    const forecast = Promise.withResolvers();
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': () => forecast.promise });
    renderApp('/forecast');
    const working = await screen.findByText('Working out the forecast…');
    expect(working.closest('[role=status]')).toBeInTheDocument();
    forecast.resolve(short);
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(screen.queryByText('Working out the forecast…')).not.toBeInTheDocument();
  });

  it('keeps the forecast on screen while it works out other dates', async () => {
    const later = Promise.withResolvers();
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
        query.get('months') === '12' ? short : later.promise,
    });
    const { user } = renderApp('/forecast');
    await screen.findByText('Money runs out on 1 Jan 2027');
    await pick(user, 'Next 6 months');
    expect(await screen.findByText('Working out the forecast…')).toBeInTheDocument();
    expect(screen.getByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    later.resolve({
      ...short,
      events: [],
      firstShortDay: null,
      firstEmptyDay: null,
      shortPayments: [],
    });
    expect(
      await screen.findByText(/Nothing is expected in or out in this time/),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Working out the forecast…')).not.toBeInTheDocument();
    });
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
              funding: {
                to: '2027-12-31',
                balances: true,
                gaps: [],
                trend: trend({ perMonth: 500 }),
              },
              shortPayments: [],
              lowest: day({ date: '2026-12-31', balance: 1000 }),
              events: [],
              months: short.months.map((month) =>
                month.month === '2026-12' ? { ...month, growth: null } : month,
              ),
            },
    });
    const { user } = renderApp('/forecast');
    expect(await screen.findByText('Money runs out on 1 Jan 2027')).toBeInTheDocument();
    expect(
      screen.getByText('At its lowest, on 1 Jan 2027, you’d be £95.00 short.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Payments that couldn’t be covered: Rent on 1 Jan 2027 (£100.00).'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Overdue')).toBeInTheDocument();
    expect(screen.getAllByText('Target')).toHaveLength(2);
    expect(screen.getByText('£5.00 of £20.00 funded')).toBeInTheDocument();
    expect(screen.getByTestId('event-Rent-2027-01-01')).toHaveTextContent('£90.00 not funded');
    const months = screen.getByRole('table', { name: 'Forecast by month' });
    expect(
      cellsIn(within(months).getByTestId('month-2027-01')).map((cell) => cell.textContent),
    ).toEqual([
      'Jan 2027',
      '£10.00',
      '£3,000.00',
      '£105.00',
      '£15.00',
      '£2,900.00',
      '–£0.00',
      '-£95.00 1 Jan 2027',
      '-£105.00',
    ]);
    expect(cellsIn(within(months).getByTestId('month-2026-12'))[4]).toHaveTextContent('–');

    await pick(user, 'To the end of next month');
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Every target and payment in the next 12 months is funded, up to 31 Dec 2027, and the lowest you’d have on hand each month is growing by about £5 a month.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        `At its lowest in the days shown, on ${formatDate('2026-12-31')}, you’d have £10.00 on hand.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nothing is expected in or out in this time/)).toBeInTheDocument();
    expect(cellsIn(screen.getByTestId('month-2026-12'))[8]).toHaveTextContent('–');
    expect(
      api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString()),
    ).toEqual(['months=12', 'months=1']);
  });

  it('leaves out what’s set aside for longer targets, and warns when bills would need it', async () => {
    const rent = event({
      date: '2027-01-01',
      name: 'Rent',
      amount: -10_000,
      balance: -9000,
      setAside: 40_000,
    });
    const house = event({
      date: '2027-01-02',
      name: 'House',
      amount: -40_000,
      kind: 'target',
      target: -40_000,
      funded: 40_000,
      fromSetAside: 40_000,
    });
    const dips = {
      ...short,
      days: [
        day({ date: '2026-12-30', balance: 1000, setAside: 40_000 }),
        day({ date: '2027-01-01', balance: -9000, setAside: 40_000 }),
        day({ date: '2027-01-02', balance: -9000 }),
      ],
      events: [rent, { ...house, balance: -9000 }],
      months: short.months.map((month) =>
        month.month === '2026-12' ? { ...month, setAside: 40_000 } : month,
      ),
      lowest: day({ date: '2027-01-01', balance: -9000, setAside: 40_000 }),
      firstEmptyDay: null,
      shortPayments: [rent],
    };
    const all = {
      ...dips,
      firstEmptyDay: '2027-01-02',
      shortPayments: [rent, { ...house, balance: -9000 }],
    };
    const fine = {
      ...dips,
      firstShortDay: null,
      shortPayments: [],
      lowest: day({ date: '2026-12-30', balance: 1000, setAside: 40_000 }),
    };
    const forecasts = new Map<string, unknown>([
      ['12', dips],
      ['6', all],
    ]);
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
        forecasts.get(query.get('months') ?? '') ?? fine,
    });
    const { user } = renderApp('/forecast');
    expect(
      await screen.findByText('You’d need money set aside for longer targets on 1 Jan 2027'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'At its lowest, on 1 Jan 2027, you’d be £90.00 short, with £400.00 set aside.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Payments that would use it: Rent on 1 Jan 2027 (£100.00).'),
    ).toBeInTheDocument();
    expect(await screen.findByText('£400.00 more from set aside')).toBeInTheDocument();
    expect(cellsIn(screen.getByTestId('month-2026-12'))[6]).toHaveTextContent('£400.00');

    await pick(user, 'Next 6 months');
    expect(await screen.findByText('Money runs out on 2 Jan 2027')).toBeInTheDocument();
    expect(
      screen.getByText('You’d be using money set aside for longer targets from 1 Jan 2027.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Payments that couldn’t be covered: House on 2 Jan 2027 (£400.00).'),
    ).toBeInTheDocument();

    await pick(user, 'Next 3 months');
    expect(
      await screen.findByText(
        `At its lowest in the days shown, on ${formatDate('2026-12-30')}, you’d have £10.00 on hand, and £400.00 more set aside for longer targets.`,
      ),
    ).toBeInTheDocument();
  });

  it('says the budget doesn’t balance when anything in the next year isn’t funded, and lists what', async () => {
    const gaps = [
      gap({ date: '2027-04-01', name: 'Holiday', short: 4000, kind: 'saving' }),
      gap({ date: '2027-04-03', name: 'Food', short: 2500 }),
      gap({ date: '2027-04-10', name: 'Food', short: 1000 }),
      gap({ date: '2027-05-01', name: 'Holiday', short: 4500, kind: 'saving' }),
      gap({ date: '2027-06-01', name: 'Holiday', short: 5000, kind: 'saving' }),
      ...['Rent', 'Gym', 'Water', 'Phone', 'Gas'].map((name) =>
        gap({ date: '2027-06-02', name, short: 100, kind: 'scheduled' }),
      ),
    ];
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        funding: { to: '2027-12-31', balances: false, gaps, trend: trend({ perMonth: 0 }) },
      },
    });
    const { user } = renderApp('/forecast');
    const answer = await screen.findByTestId('budget-balance');
    expect(answer).toHaveTextContent('The budget doesn’t balance');
    expect(answer).toHaveTextContent(
      '7 targets and payments aren’t fully funded in the next 12 months.',
    );
    const listed = () =>
      within(answer)
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    expect(within(answer).queryByRole('list')).not.toBeInTheDocument();
    await user.click(within(answer).getByRole('button', { name: 'Show which' }));
    expect(listed()).toHaveLength(7);
    expect(listed().slice(0, 3)).toEqual([
      'Holiday (saving): £40.00 short on 1 Apr 2027, and 2 more times',
      'Food: £25.00 short on 3 Apr 2027, and 1 more time',
      'Rent: £1.00 short on 2 Jun 2027',
    ]);
    await user.click(within(answer).getByRole('button', { name: 'Hide' }));
    expect(within(answer).queryByRole('list')).not.toBeInTheDocument();
  });

  it('says when a share that was missed on its day is funded later in the month', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        events: [
          missedShare('Rent', { madeUp: { amount: 4000, by: '2027-01-08' } }),
          missedShare('Gifts', { madeUp: { amount: 1500, by: '2027-01-08' }, short: 2500 }),
          missedShare('Trips', { short: 4000 }),
        ],
      },
    });
    renderApp('/forecast');
    const row = await screen.findByTestId('event-Rent-2027-01-01');
    expect(row).toHaveTextContent('Funded by 8 Jan');
    expect(row).not.toHaveTextContent('£0.00 of');
    expect(screen.getByTestId('event-Gifts-2027-01-01')).toHaveTextContent(
      '£15.00 of £40.00 funded by 8 Jan',
    );
    expect(screen.getByTestId('event-Trips-2027-01-01')).toHaveTextContent(
      /£0\.00 of £40\.00 funded(?! by)/,
    );
  });

  it('says when a target is short because of spending, and how much of it that explains', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        events: [
          target({ name: 'Food', funded: 1000, alreadySpent: 3000 }),
          target({ name: 'Fun', funded: 0, alreadySpent: 1500 }),
          target({ name: 'Gifts', funded: 500, alreadySpent: 0 }),
        ],
        months: short.months.map((month) =>
          month.month === '2026-12' ? { ...month, unfunded: 10_500, alreadySpent: 4500 } : month,
        ),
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
    expect(cellsIn(screen.getByTestId('month-2026-12'))[4]).toHaveTextContent(
      '£105.00 £45.00 already spent',
    );
    expect(cellsIn(screen.getByTestId('month-2027-01'))[4]).toHaveTextContent('£15.00');
  });

  it('lists the ledger from what’s in the accounts, less what’s set aside already, with each share put away', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        opening: 100_000,
        setAside: 40_000,
        events: [
          saving({
            amount: -2330,
            target: -2330,
            funded: 2330,
            balance: 57_670,
            setAside: 42_330,
            age: 12,
          }),
          saving({ date: '2027-01-02', name: 'Car', amount: 1000, balance: 58_670 }),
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
      '30 DecIn your accounts£1,000.00–£0.00',
      '30 DecAlready set aside for longer targets-£400.00£600.00£400.00',
      '30 DecHoliday Saving-£23.3012 days£576.70£423.30',
      '2 Jan 2027Car Taken back from saving£10.00£586.70–£0.00',
    ]);
    unmount();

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
      '2 Jan 2027Car Taken back from saving£10.00£586.70',
    ]);
  });

  it('forecasts any dates you pick, and keeps them in the address', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': short });
    const [start, end] = [
      `${addMonths(currentMonth(), 2)}-01`,
      `${addMonths(currentMonth(), 4)}-10`,
    ];
    const { user } = renderApp(`/forecast?start=${start}&end=${end}`);
    expect(await screen.findByText('Your own dates')).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Ledger' })).toBeInTheDocument();
    const day = `${addMonths(currentMonth(), 3)}-10`;
    const input = screen.getByLabelText('From');
    await user.click(input);
    await user.clear(input);
    await user.type(input, dayjs(day).format('D MMM YYYY'));
    await user.keyboard('{Enter}{Enter}');
    const asked = () =>
      api.sent('GET', '/api/reports/forecast').map((request) => request.query.toString());
    await waitFor(() => {
      expect(asked().filter((query) => query !== 'months=12')).toEqual([
        `from=${start}&to=${end}`,
        `from=${day}&to=${end}`,
      ]);
    });
  });

  it('says the budget doesn’t balance when only the lowest on hand is falling', async () => {
    const funding = {
      to: '2027-12-31',
      balances: false,
      gaps: [],
      trend: trend({ perMonth: -3000 }),
    };
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, funding } });
    renderApp('/forecast');
    const answer = await screen.findByTestId('budget-balance');
    expect(answer).toHaveTextContent('The budget doesn’t balance');
    expect(answer).toHaveTextContent(
      'is funded, up to 31 Dec 2027, but the lowest you’d have on hand each month is falling by about £30 a month.',
    );
    expect(within(answer).queryByRole('list')).not.toBeInTheDocument();
  });
});
