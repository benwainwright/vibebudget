import { type PotPlan, type PotSettings, type Forecast } from '@budget/core';
import { render, screen, within } from '@testing-library/react';
import { type ReactElement, type ReactNode, isValidElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SummaryLines } from '#src/components/CategorySummary/SummaryLines.tsx';
import { DayDetails as AgeDetails } from '#src/components/ForecastCharts/AgeChart/DayDetails.tsx';
import { useAgeChart } from '#src/components/ForecastCharts/AgeChart/useAgeChart.ts';
import { DayDetails as BalanceDetails } from '#src/components/ForecastCharts/BalanceChart/DayDetails.tsx';
import { BELOW_ZERO, ON_HAND } from '#src/components/ForecastCharts/chart-style.ts';
import { Key } from '#src/components/ForecastCharts/Key.tsx';
import { LowestKeys } from '#src/components/ForecastCharts/LowestChart/LowestKeys.tsx';
import { MonthDetails } from '#src/components/ForecastCharts/LowestChart/MonthDetails.tsx';
import { useLowestChart } from '#src/components/ForecastCharts/LowestChart/useLowestChart.ts';
import { pointing } from '#src/components/ForecastCharts/pointing.tsx';
import { SettleOptions } from '#src/components/OverduePayment/Settle/SettleOptions.tsx';
import { PlanSummary } from '#src/components/PotsPanel/PlanSummary.tsx';
import { PotHistory } from '#src/components/PotsPanel/PotHistory.tsx';
import { PotProblems } from '#src/components/PotsPanel/PotProblems.tsx';
import { TargetSteps } from '#src/components/TargetProgressBar/TargetSteps.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const textOf = (element: ReactNode) => {
  const { container, unmount } = render(element);
  const { textContent } = container;
  unmount();
  return textContent;
};

const totals = { leftover: 0, assigned: 100, activity: -50, available: 50, toAdd: 0, overfunded: null };

describe('the totals of chosen categories', () => {
  it('show income only for the whole budget, and a dash where there’s nothing to say', () => {
    render(<SummaryLines totals={totals} />);
    expect(screen.queryByText('Income')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(textOf(<SummaryLines totals={totals} income={0} />)).toContain('Income£0.00');
  });

  it('are red only when less than nothing is available', () => {
    const { rerender } = render(<SummaryLines totals={{ ...totals, available: -1 }} />);
    expect(screen.getByText('-£0.01').closest('.ant-typography-danger')).not.toBeNull();
    expect(screen.getByText('-£0.50').closest('.ant-typography-danger')).toBeNull();
    rerender(<SummaryLines totals={{ ...totals, available: 0, assigned: 7 }} />);
    expect(document.querySelector('.ant-typography-danger')).toBeNull();
  });
});

const plan = (fields: object = {}) => ({ transfers: [], heldBack: 0, pots: [], missing: [], ...fields }) as unknown as PotPlan;

const settings = { enabled: true, keepInAccount: 5000, accountId: 'joint' } as unknown as PotSettings;

const summary = (fields: object) => textOf(<PlanSummary plan={plan(fields)} settings={settings} />);

const status = (fields: object) =>
  ({
    error: null,
    pots: [],
    accounts: [
      { id: 'main', name: 'Main' },
      { id: 'joint', name: 'Joint' },
    ],
    recent: [],
    ...fields,
  }) as unknown as Parameters<typeof PotProblems>[0]['data'];

const problems = (fields: object, accountId = 'joint') =>
  textOf(<PotProblems data={status(fields)} settings={{ ...settings, accountId }} />);

const potName = (id: string) => `Pot ${id}`;

describe('the pots panel', () => {
  it('says what it would move and what stays', () => {
    expect(summary({})).toBe('Your pots match your budget.');
    const text = summary({
      transfers: [
        { potId: 'a', name: 'Bills', amount: 500 },
        { potId: 'b', name: 'Fun', amount: -250 },
      ],
      heldBack: 100,
      pots: [
        { potId: 'c', name: 'Car', keptByMinimum: 1000, minimum: 1000 },
        { potId: 'd', name: 'Dog', keptByMinimum: 0, minimum: 1000 },
      ],
    });
    expect(text).toContain('£1.00 stays out of the pots, to keep £50.00 in the account.');
    expect(text).toContain('£10.00 stays in Car, to keep its £10.00 minimum.');
    expect(text).not.toContain('Dog');
    expect(text).toMatch(/£5\.00 into Bills.*£2\.50 out of Fun/);
  });

  it('says when Monzo returned none, and for which account', () => {
    expect(problems({})).toBe('Monzo didn’t return any pots for Joint.');
    expect(problems({}, 'gone')).toBe('Monzo didn’t return any pots for this account.');
    expect(problems({ pots: [{ id: 'a' }] })).toBe('');
    expect(problems({ error: 'offline' })).toBe('Couldn’t read your pots from Monzooffline');
  });

  it('lists the last five moves', () => {
    const recent = Array.from({ length: 6 }, (_item, index) => ({
      id: String(index),
      potId: String(index),
      amount: index === 0 ? -250 : 500,
      status: index === 1 ? 'failed' : 'done',
      error: index === 1 ? 'refused' : null,
      createdAt: '2026-12-14T12:00:00Z',
    }));
    render(<PotHistory data={status({ recent })} potName={potName} />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveTextContent('£2.50 out of Pot 0Done');
    expect(rows[1]).toHaveTextContent('£5.00 into Pot 1Failed');
    expect(screen.getByTitle('refused')).toBeInTheDocument();
    expect(textOf(<PotHistory data={status({})} potName={potName} />)).toBe('');
  });
});

type SettleProperties = Parameters<typeof SettleOptions>[0];

const settleOptions = (shown: number, all = 20) =>
  render(
    <SettleOptions
      {...({
        options: { data: Array.from({ length: all }) },
        search: '',
        setSearch: vi.fn(),
        choose: vi.fn(),
        accountName: () => 'Main',
        found: Array.from({ length: shown }, (_item, index) => ({
          id: String(index),
          payee: 'Shop',
          memo: '',
          date: '2026-12-01',
          amount: -100,
        })),
      } as unknown as SettleProperties)}
    />,
  );

describe('what an overdue payment could be', () => {
  it('shows ten, and says how many more there are', () => {
    const first = settleOptions(12);
    expect(within(screen.getByRole('list')).getAllByText('Shop')).toHaveLength(10);
    expect(screen.getByText('2 more. Search to find them.')).toBeInTheDocument();
    first.unmount();
    settleOptions(10);
    expect(screen.queryByText(/more\. Search/)).not.toBeInTheDocument();
    expect(screen.queryByText('Nothing matches that search.')).not.toBeInTheDocument();
  });

  it('says when nothing matches, and shows nothing when there’s nothing to choose from', () => {
    const none = settleOptions(0);
    expect(screen.getByText('Nothing matches that search.')).toBeInTheDocument();
    none.unmount();
    expect(settleOptions(0, 0).container).toBeEmptyDOMElement();
  });
});

describe('the steps of a target', () => {
  it('are evenly spread, but for the one it’s at', () => {
    render(<TargetSteps steps={4} step={2} due={300} total={1000} />);
    expect(screen.getAllByTestId('target-step').map(({ style }) => style.left)).toEqual(['25%', '30%', '75%']);
  });
});

const colourOf = (element: ReactElement) => {
  const { container, unmount } = render(element);
  const { style } = container.querySelector<HTMLElement>('[aria-hidden]')!;
  const colours = { background: style.background, border: style.borderTopColor };
  unmount();
  return colours;
};

const paid = (count: number) => Array.from({ length: count }, (_item, index) => ({ name: `Bill ${String(index)}`, age: 3 }));

const trend = (perMonth: number) => textOf(<LowestKeys trend={{ perMonth } as Parameters<typeof LowestKeys>[0]['trend']} />);

const details = (count: number) =>
  textOf(
    <AgeDetails
      day={{ date: '2026-12-14', age: 3, average: 4, paid: paid(count) } as unknown as Parameters<typeof AgeDetails>[0]['day']}
    />,
  );

describe('chart details', () => {
  it('key each line in its colour', () => {
    expect(colourOf(<Key colour="red">Line</Key>)).toMatchObject({ background: 'red' });
    expect(
      colourOf(
        <Key colour="red" shape="dashed">
          Trend
        </Key>,
      ),
    ).toEqual({ background: '', border: 'red' });
    const day = { date: '2026-12-14', balance: 0, setAside: 0 };
    const overdrawn = colourOf(<BalanceDetails day={{ ...day, balance: -1 }} />);
    expect(overdrawn).toEqual(colourOf(<Key colour={BELOW_ZERO}>On hand</Key>));
    expect(colourOf(<BalanceDetails day={day} />)).toEqual(colourOf(<Key colour={ON_HAND}>On hand</Key>));
  });

  it('say which way the trend goes', () => {
    expect(trend(1000)).toBe('LowestTrend, up £10 a month');
    expect(trend(-1000)).toBe('LowestTrend, down £10 a month');
    expect(trend(0)).toBe('LowestTrend, flat');
    const month = { month: '2026-12', date: '2026-12-14', balance: 100, setAside: 0 };
    const details = (value: number | null) =>
      textOf(<MonthDetails month={{ ...month, trend: value } as Parameters<typeof MonthDetails>[0]['month']} />);
    expect(details(500)).toContain('Trend£5');
    expect(details(null)).not.toContain('Trend');
  });

  it('list six payments, and count the rest', () => {
    expect(details(6)).not.toContain('more');
    expect(details(8)).toContain('and 2 more');
    expect(details(8)).not.toContain('Bill 6');
  });

  it('are for the row pointed at', () => {
    const rows = [{ id: 'a' }, { id: 'b' }];
    const tooltip = pointing(rows, ({ id }) => id);
    const point = (isActive: boolean, payload: unknown) =>
      tooltip({ active: isActive, payload: [{ payload }] } as unknown as Parameters<typeof tooltip>[0]);
    expect(point(true, rows[1])).toBe('b');
    expect(point(false, rows[1])).toBeNull();
    expect(point(true, { id: 'b' })).toBeNull();
    expect(isValidElement(point(true, rows[0]))).toBe(false);
  });
});

const forecast = (fields: object) =>
  ({
    from: '2026-12-14',
    to: '2027-03-31',
    months: [],
    events: [],
    trend: null,
    funding: { trend: { from: '2027-01' } },
    ...fields,
  }) as unknown as Forecast;

const month = (name: string, balance: number) => ({ month: name, lowest: { date: `${name}-10`, balance, setAside: 0 } });

describe('the lowest on hand each month', () => {
  it('starts after this month, with the trend worked out for each', () => {
    const { current } = runHook(() =>
      useLowestChart(
        forecast({
          months: [month('2026-12', 1), month('2027-01', 100), month('2027-02', -100), month('2027-03', 0)],
          trend: { from: '2027-01', to: '2027-03', start: 0, end: 200, perMonth: 100 },
        }),
      ),
    );
    expect(current().months.map(({ trend, fill }) => [trend, fill])).toEqual([
      [0, ON_HAND],
      [100, BELOW_ZERO],
      [200, ON_HAND],
    ]);
    expect(current()).toMatchObject({ isEverBelow: true, isLabelled: true });
  });

  it('is labelled until there are too many, and never below zero at nothing', () => {
    const many = Array.from({ length: 15 }, (_item, index) => month(`2028-${String(index + 1).padStart(2, '0')}`, 0));
    const chart = (count: number) => runHook(() => useLowestChart(forecast({ months: many.slice(0, count) }))).current();
    expect(chart(14)).toMatchObject({ isLabelled: true, isEverBelow: false });
    expect(chart(15)).toHaveProperty('isLabelled', false);
    expect(chart(1).months[0]).toHaveProperty('trend', null);
  });
});

const paidOn = (date: string, fields: { age: number | null; amount: number }) => ({ date, name: 'Bill', ...fields });

describe('the age of money', () => {
  it('averages each day by amount, and over the thirty days to it', () => {
    const events = [
      paidOn('2026-12-14', { age: 10, amount: -100 }),
      paidOn('2026-12-15', { age: 20, amount: -300 }),
      paidOn('2026-12-15', { age: 40, amount: -100 }),
      paidOn('2026-12-15', { age: null, amount: 500 }),
      paidOn('2027-01-13', { age: 4, amount: -400 }),
    ];
    const { ages, domain } = runHook(() => useAgeChart(forecast({ events }))).current();
    expect(ages.map(({ date, age, average }) => [date, age, average])).toEqual([
      ['2026-12-14', 10, 10],
      ['2026-12-15', 25, 22],
      ['2027-01-13', 4, 14.5],
    ]);
    expect(domain).toEqual([Date.parse('2026-12-14'), Date.parse('2027-03-31')]);
  });
});
