import type { Month } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { fetchMonthsNear } from '#src/queries/months-near.ts';
import { budget } from './support/budget-page.tsx';
import { mockApi } from './support/harness.tsx';

const answering = (missing?: Month) =>
  mockApi({
    'GET /api/budgets': ({ query }: { query: URLSearchParams }) =>
      query
        .get('months')!
        .split(',')
        .filter((month) => month !== missing)
        .map((month) => ({ ...budget(), month })),
  });
const freshFor = (staleTime: number) =>
  new QueryClient({ defaultOptions: { queries: { staleTime } } });
const asked = (api: ReturnType<typeof mockApi>) =>
  api.sent('GET', '/api/budgets').map(({ query }) => query.get('months'));

const AROUND_DECEMBER = '2026-08,2026-09,2026-10,2026-11,2027-01,2027-02,2027-03,2027-04';

describe('fetching the budgets of the months around one', () => {
  it('fetches four either way in one go, then waits until one close by is missing', async () => {
    const api = answering();
    const queryClient = freshFor(60_000);
    await fetchMonthsNear(queryClient, '2026-12');
    expect(asked(api)).toEqual([AROUND_DECEMBER]);
    expect(queryClient.getQueryData(['budget', '2027-03'])).toMatchObject({ month: '2027-03' });
    queryClient.setQueryData(['budget', '2026-12'], budget());
    await fetchMonthsNear(queryClient, '2027-01');
    await fetchMonthsNear(queryClient, '2027-02');
    expect(asked(api)).toHaveLength(1);
    await fetchMonthsNear(queryClient, '2027-03');
    expect(asked(api).slice(1)).toEqual(['2027-05,2027-06,2027-07']);
  });

  it('fetches out of date months again, but not twice at once', async () => {
    const api = answering();
    const queryClient = new QueryClient();
    await Promise.all([
      fetchMonthsNear(queryClient, '2026-12'),
      fetchMonthsNear(queryClient, '2026-12'),
    ]);
    expect(asked(api)).toEqual([AROUND_DECEMBER]);
    await fetchMonthsNear(queryClient, '2026-12');
    expect(asked(api)).toEqual([AROUND_DECEMBER, AROUND_DECEMBER]);
  });

  it('keeps the rest when one month is missing from the answer', async () => {
    answering('2027-01');
    const queryClient = new QueryClient();
    await fetchMonthsNear(queryClient, '2026-12');
    expect(queryClient.getQueryData(['budget', '2027-01'])).toBeUndefined();
    expect(queryClient.getQueryData(['budget', '2027-02'])).toBeDefined();
  });
});
