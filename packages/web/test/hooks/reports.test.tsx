import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Forecast, Scenario } from '@budget/core';
import { useAgeChart } from '#src/components/features/forecast/ForecastCharts/AgeChart/useAgeChart.ts';
import { useBalanceChart } from '#src/components/features/forecast/ForecastCharts/BalanceChart/useBalanceChart.ts';
import { useLowestChart } from '#src/components/features/forecast/ForecastCharts/LowestChart/useLowestChart.ts';
import {
  useLabelled,
  useLabelledDays,
} from '#src/components/features/forecast/ForecastCharts/useLabelled.ts';
import { useLedger } from '#src/components/features/forecast/ForecastReport/Ledger/useLedger.ts';
import { useForecastReport } from '#src/components/features/forecast/ForecastReport/useForecastReport.ts';
import { ROWS_AT_ONCE } from '#src/components/core/MoreRows/useDrawnRows.ts';
import { usePayeeReport } from '#src/components/features/reports/PayeeReport/usePayeeReport.ts';
import { useReportRange } from '#src/components/features/reports/useReportRange.ts';
import { useReportHeading } from '#src/components/features/reports/ReportTable/ReportHeading/useReportHeading.ts';
import { day, event, short, trend } from '#test/support/forecast.tsx';
import { onPhone } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const forecastOf = (fields: Record<string, unknown> = {}) =>
  ({ ...short, ...fields }) as unknown as Forecast;
const YEAR = Array.from(
  { length: 12 },
  (_item, index) => `2027-${String(index + 1).padStart(2, '0')}`,
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useAgeChart', () => {
  it('averages the age of money by day, and over the days before', () => {
    const events = [
      event({ date: '2027-01-01', amount: -100, age: 10 }),
      event({ date: '2027-01-01', amount: -300, age: 20 }),
      event({ date: '2027-01-02', amount: -100, age: null }),
      event({ date: '2027-01-20', amount: -400, age: 5 }),
    ];
    const { ages, domain } = renderHook(() => useAgeChart(forecastOf({ events }))).result.current;
    expect(ages.map(({ date, age, average }) => ({ date, age, average }))).toEqual([
      { date: '2027-01-01', age: 17.5, average: 17.5 },
      { date: '2027-01-20', age: 5, average: 11.25 },
    ]);
    expect(domain).toEqual([Date.parse(short.from), Date.parse(short.to)]);
  });
});

const chart = (...balances: number[]) => {
  const days = balances.map((balance, index) =>
    day({ date: `2027-01-0${String(index + 1)}`, balance }),
  );
  return renderHook(() => useBalanceChart(forecastOf({ days }))).result.current;
};

describe('useBalanceChart', () => {
  it('changes colour where the balance goes below zero', () => {
    expect(chart(300, -100)).toMatchObject({
      isEverBelow: true,
      zero: 0.75,
      colour: 'url(#on-hand-line)',
    });
  });

  it('keeps to one colour on either side of zero', () => {
    const [above, below] = [chart(300, 100), chart(-100, -300)];
    expect(above).toMatchObject({ isEverBelow: false, zero: 1 });
    expect(below).toMatchObject({ isEverBelow: true, zero: 0 });
    expect(above.colour).not.toBe(below.colour);
  });
});

describe('useLowestChart', () => {
  it('leaves out the months before the trend, and draws the trend across the rest', () => {
    const forecast = forecastOf({ trend: trend({ perMonth: 100, to: '2027-03' }) });
    const { months, isEverBelow, isLabelled } = renderHook(() => useLowestChart(forecast)).result
      .current;
    expect(months.map(({ month, balance, trend: on }) => ({ month, balance, on }))).toEqual([
      { month: '2027-01', balance: -9500, on: 100_000 },
    ]);
    expect({ isEverBelow, isLabelled }).toEqual({ isEverBelow: true, isLabelled: true });
  });

  it('has no trend to draw without one', () => {
    expect(
      renderHook(() => useLowestChart(forecastOf())).result.current.months[0]?.trend,
    ).toBeNull();
  });
});

describe('useLabelled', () => {
  it('labels every month where there’s room, and fewer on a phone', () => {
    expect(renderHook(() => useLabelled(YEAR)).result.current).toEqual(YEAR);
    onPhone();
    expect(renderHook(() => useLabelled(YEAR)).result.current).toEqual([
      '2027-01',
      '2027-03',
      '2027-05',
      '2027-07',
      '2027-09',
      '2027-11',
    ]);
  });
});

describe('useLabelledDays', () => {
  it('labels the first of each month inside the range', () => {
    expect(renderHook(() => useLabelledDays(forecastOf())).result.current).toEqual(['2027-01-01']);
  });
});

describe('useForecastReport', () => {
  const routes = { 'GET /api/reports/forecast': short };

  it('asks for the dates in the address, and can change them', async () => {
    const hook = runHook(() => useForecastReport({ scenario: { id: 's1' } } as never), {
      path: '/reports/forecast?months=6',
      routes,
    });
    await waitFor(() => {
      expect(hook.current().data).toBeDefined();
    });
    expect(hook.api.requests[0]?.query.toString()).toBe('months=6&scenario=s1');
    await hook.act(({ show }) => {
      show({ from: '2027-01-01', to: '2027-06-30' });
    });
    expect(hook.address()).toBe('/reports/forecast?start=2027-01-01&end=2027-06-30');
    await hook.act(({ show }) => {
      show({ preset: '12' });
    });
    expect(hook.address()).toBe('/reports/forecast?months=12');
  });
});

describe('switching the forecast to a scenario', () => {
  it('never shows the real budget’s forecast as the scenario’s', async () => {
    const scenario = Promise.withResolvers();
    const chosen: { current: Scenario | null } = { current: null };
    const hook = runHook(() => useForecastReport({ scenario: chosen.current }), {
      routes: {
        'GET /api/reports/forecast': ({ query }: { query: URLSearchParams }) =>
          query.has('scenario') ? scenario.promise : short,
      },
    });
    await waitFor(() => {
      expect(hook.current().data).toBeDefined();
    });
    chosen.current = { id: 's1' } as Scenario;
    hook.rerender();
    expect(hook.current()).toMatchObject({ data: undefined, isUpdating: true });
    scenario.resolve(short);
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ data: short, isUpdating: false });
    });
  });
});

describe('useLedger', () => {
  it('draws a few payments at first, then more, starting again for other dates', async () => {
    const events = Array.from({ length: ROWS_AT_ONCE + 1 }, (_item, index) =>
      event({ name: `Payment ${String(index)}` }),
    );
    const shown = { current: forecastOf({ events }) };
    const hook = runHook(() => useLedger(shown.current));
    expect(hook.current()).toMatchObject({ hasMore: true, events: { length: ROWS_AT_ONCE } });
    await hook.act(({ showMore }) => {
      showMore();
    });
    expect(hook.current()).toMatchObject({ hasMore: false, events: { length: ROWS_AT_ONCE + 1 } });
    shown.current = forecastOf({ events, to: '2027-06-30' });
    hook.rerender();
    expect(hook.current().hasMore).toBe(true);
  });
});

const row = (payee: string) => ({ payee, total: -100, amounts: [-100], count: 1 });

describe('usePayeeReport', () => {
  const routes = {
    'GET /api/reports/payees': { months: ['2026-12'], rows: [row('Cafe'), row('Tesco')] },
    'GET /api/payees': [{ name: 'Cafe', tags: ['treats'] }],
  };

  it('searches payees, or groups them by tag', async () => {
    const hook = runHook(usePayeeReport, { path: '/?range=year', routes });
    await waitFor(() => {
      expect(hook.current().shown.map(({ name }) => name)).toEqual(['Cafe', 'Tesco']);
    });
    await hook.act(({ setSearch }) => {
      setSearch(' TES ');
    });
    expect(hook.current().shown.map(({ name }) => name)).toEqual(['Tesco']);
    await hook.act(({ setGrouping, setSearch }) => {
      setGrouping('tag');
      setSearch('treats');
    });
    expect(hook.current()).toMatchObject({ what: 'tag', shown: [{ name: 'treats' }] });
  });

  it('links to the transactions behind a payee', () => {
    const { transactionsOf } = runHook(usePayeeReport, {
      path: '/?from=2026-01-01&to=2026-01-31',
    }).current();
    expect(decodeURIComponent(transactionsOf('payee = Cafe')).replaceAll('+', ' ')).toContain(
      'payee = Cafe and date >= 2026-01-01 and date <= 2026-01-31',
    );
  });
});

describe.each([
  { name: 'useReportRange', useIt: useReportRange },
  { name: 'useReportHeading', useIt: useReportHeading },
])('$name', ({ useIt }) => {
  it('keeps the dates in the address, beside what else is there', async () => {
    const hook = runHook(useIt, { path: '/reports?tab=payees&range=year' });
    await hook.act(({ change }) => {
      change({ from: '2026-01-01', to: '2026-01-31' });
    });
    expect(hook.address()).toBe('/reports?tab=payees&from=2026-01-01&to=2026-01-31');
    expect(hook.current().range).toMatchObject({ from: '2026-01-01', to: '2026-01-31' });
    await hook.act(({ change }) => {
      change({ preset: 'year' } as never);
    });
    expect(hook.address()).toBe('/reports?tab=payees&range=year');
  });
});
