import { formatDate } from '#src/lib/format.ts';
import { monthRange } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { scale } from '#src/components/features/forecast/ForecastCharts/scale.ts';
import { mockApi, renderApp } from './support/harness.tsx';
import { day, event, short, onPhone } from './support/forecast.tsx';

const chart = async (name: string) => {
  const found = await screen.findByRole('group', { name });
  await waitFor(() => {
    expect(found.querySelector('.recharts-cartesian-axis-tick-value')).not.toBeNull();
  });
  return found;
};

const ticks = (of: HTMLElement, axis: 'xAxis' | 'yAxis') =>
  [...of.querySelectorAll(`.recharts-${axis}-tick-labels .recharts-cartesian-axis-tick-value`)].map(
    (tick) => tick.textContent,
  );

const pointAt = (of: HTMLElement, across: number) => {
  fireEvent.mouseMove(of.querySelector('.recharts-wrapper') as Element, {
    clientX: across,
    clientY: 100,
  });
};

const line = async (balances: number[]) => {
  mockApi({
    'GET /api/accounts': [],
    'GET /api/reports/forecast': {
      ...short,
      days: balances.map((balance, index) =>
        day({ date: `2027-01-0${String(index + 1)}`, balance }),
      ),
    },
  });
  const { unmount } = renderApp('/forecast');
  const drawn = await chart('Money on hand and set aside');
  const stroke = drawn.querySelector('.recharts-area-curve')?.getAttribute('stroke');
  unmount();
  return stroke;
};

describe('forecast report', () => {
  beforeEach(() => {
    const room = (side: number) =>
      function (this: Element) {
        return this.classList.contains('recharts-responsive-container') ? side : 0;
      };
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(room(800));
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(room(260));
  });

  it('draws what’s on hand and set aside each day, and says how much where you point', async () => {
    const days = [
      day({ date: '2026-12-30', balance: 2000, setAside: 500 }),
      day({ date: '2026-12-31', balance: 1000, setAside: 500 }),
      day({ date: '2027-01-01', balance: -9000, setAside: 700 }),
    ];
    mockApi({ 'GET /api/accounts': [], 'GET /api/reports/forecast': { ...short, days } });
    renderApp('/forecast');
    const balance = await chart('Money on hand and set aside');
    expect(balance.querySelectorAll('.recharts-line-curve, .recharts-area-curve')).toHaveLength(2);
    expect(ticks(balance, 'yAxis')).toEqual(['-£100', '-£50', '£0', '£50']);
    expect(ticks(balance, 'xAxis')).toEqual(['Jan 2027']);
    const stop = balance.querySelector('stop') as Element;
    expect(Number(stop.getAttribute('offset'))).toBeCloseTo(2000 / 11_000);
    pointAt(balance, 780);
    expect(await within(balance).findByText('1 Jan 2027')).toBeInTheDocument();
    expect(balance).toHaveTextContent('On hand-£90.00Set aside£7.00');
    pointAt(balance, 90);
    expect(await within(balance).findByText(formatDate('2026-12-30'))).toBeInTheDocument();
    expect(balance).toHaveTextContent('On hand£20.00Set aside£5.00');
  });

  it('draws on hand in one colour when it’s all above zero, or all below', async () => {
    expect(await line([100, 100])).toBe('#0f63e6');
    expect(await line([-100, -200])).toBe('#ff4d4f');
    expect(await line([100, -200])).toBe('url(#on-hand-line)');
  });

  it('draws the lowest on hand in each month after this one, with a trendline', async () => {
    const month = (id: string, balance: number) => ({
      ...short.months[1],
      month: id,
      lowest: day({ date: `${id}-20`, balance }),
    });
    const months = [
      short.months[0],
      month('2027-01', 1000),
      month('2027-02', -9500),
      month('2027-03', 4000),
      month('2027-04', 500),
    ];
    const line = { from: '2027-01', to: '2027-03', start: -3000, end: 0, perMonth: 1500 };
    const show = (fields: Record<string, unknown>) =>
      mockApi({
        'GET /api/accounts': [],
        'GET /api/reports/forecast': { ...short, months, trend: line, ...fields },
      });
    show({});
    const { unmount } = renderApp('/forecast');
    const lowest = await chart('Lowest on hand each month');
    const bars = () =>
      [...lowest.querySelectorAll(':scope .recharts-bar-rectangle path')].map((bar) =>
        bar.getAttribute('fill'),
      );
    expect(bars().slice(0, 3)).toEqual(['#0f63e6', '#ff4d4f', '#0f63e6']);
    expect(
      [...lowest.querySelectorAll(':scope .recharts-label-list text')].map(
        (label) => label.textContent,
      ),
    ).toEqual(['£10', '-£95', '£40', '£5']);
    expect(lowest.querySelectorAll('.recharts-line-curve')).toHaveLength(1);
    expect(screen.getByText('Trend, up £15 a month')).toBeInTheDocument();
    pointAt(lowest, 330);
    expect(await within(lowest).findByText('Lowest, on 20 Feb 2027')).toBeInTheDocument();
    expect(lowest).toHaveTextContent(
      'Feb 2027Lowest, on 20 Feb 2027-£95.00Set aside then£0.00Trend-£15',
    );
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

    show({ months: months.slice(0, 1), trend: null });
    const { unmount: close } = renderApp('/forecast');
    await chart('Money on hand and set aside');
    expect(
      screen.queryByRole('group', { name: 'Lowest on hand each month' }),
    ).not.toBeInTheDocument();
    close();
    show({ months: months.slice(0, 2), trend: null });
    renderApp('/forecast');
    const one = await chart('Lowest on hand each month');
    expect(one.querySelectorAll(':scope .recharts-bar-rectangle path')).toHaveLength(1);
    expect(screen.queryByText(/^Trend,/)).not.toBeInTheDocument();
  });

  it('draws how old the money for each day’s payments is, with the average over the last 30 days', async () => {
    const paid = ({
      date,
      name,
      amount,
      age,
    }: {
      date: string;
      name: string;
      amount: number;
      age: number;
    }) => event({ date, name, amount, balance: 0, age });
    mockApi({
      'GET /api/accounts': [],
      'GET /api/reports/forecast': {
        ...short,
        to: '2027-03-31',
        events: [
          ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((name) =>
            paid({ date: '2026-12-30', name, amount: -100, age: 10 }),
          ),
          paid({ date: '2027-01-10', name: 'Rent', amount: -300, age: 20 }),
          paid({ date: '2027-01-10', name: 'Food', amount: -100, age: 40 }),
          event({ date: '2027-01-11', name: 'Pay', amount: 1000, balance: 0 }),
          paid({ date: '2027-03-31', name: 'Water', amount: -100, age: 1 }),
        ],
      },
    });
    renderApp('/forecast');
    const age = await chart('Age of money');
    expect(age.querySelectorAll('.recharts-line-dot')).toHaveLength(3);
    expect(ticks(age, 'yAxis')).toEqual([
      '0 days',
      '5 days',
      '10 days',
      '15 days',
      '20 days',
      '25 days',
    ]);
    expect(ticks(age, 'xAxis')).toEqual(['Jan 2027', 'Feb', 'Mar']);
    pointAt(age, 35);
    expect(
      await within(age).findByText(`${formatDate('2026-12-30')}: 10 days old`),
    ).toBeInTheDocument();
    expect(within(age).getByText('F')).toBeInTheDocument();
    expect(within(age).queryByText('G')).not.toBeInTheDocument();
    expect(within(age).getByText('and 2 more')).toBeInTheDocument();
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
        days: months.map((month) => day({ date: `${month}-01`, balance: 100 })),
        months: months.map((month) => ({ ...short.months[0], month })),
      },
    });
    const { unmount } = renderApp('/forecast');
    const lowest = await chart('Lowest on hand each month');
    expect(lowest.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(60);
    expect(ticks(lowest, 'xAxis')).toEqual(
      [2027, 2028, 2029, 2030, 2031].flatMap((year) => [`Jan ${String(year)}`, 'Jul']),
    );
    expect(lowest.querySelector('.recharts-label-list')).toBeNull();
    expect(ticks(await chart('Money on hand and set aside'), 'xAxis')).toHaveLength(10);
    unmount();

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
    expect(await screen.findByText('Couldn’t load the forecast')).toBeInTheDocument();
  });

  it('scales charts to round numbers, even with nothing on them', () => {
    expect(scale([0, 1_234_567], 100)).toEqual({
      ticks: [0, 500_000, 1_000_000, 1_500_000],
      domain: [0, 1_500_000],
    });
    expect(scale([-900, 400], 100).ticks).toEqual([-1000, -500, 0, 500]);
    expect(scale([950], 1).ticks).toEqual([0, 200, 400, 600, 800, 1000]);
    expect(scale([3600], 1).ticks).toEqual([0, 1000, 2000, 3000, 4000]);
    expect(scale([0], 100)).toEqual({ ticks: [0, 100], domain: [0, 100] });
  });
});
