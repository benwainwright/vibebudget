import type { RecurringSummary } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { usePriceRises } from '#src/pages/DashboardPage/PriceRises/usePriceRises.ts';
import { formatDate } from '#src/lib/format.ts';
import { mockApi, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const series = (extra: Partial<RecurringSummary> = {}): RecurringSummary => ({
  id: 'netflix',
  name: 'Netflix',
  frequency: 'monthly',
  categoryId: null,
  query: 'payee ~~ Netflix and direction = out and amount >= 9.89 and amount <= 12.09',
  sortOrder: 0,
  amount: -1099,
  anchorDate: '2026-10-03',
  nextDate: null,
  isSalary: false,
  matched: 3,
  lastDate: '2026-12-03',
  lastAmount: -1299,
  nextDue: '2027-01-03',
  next: null,
  settledByHand: null,
  priceRise: { was: -1099, now: -1299, since: '2026-12-03', yearly: 2400 },
  ...extra,
});

const STEADY = series({ id: 'gym', name: 'Gym', priceRise: null });
const WIDER = 'payee ~~ Netflix and direction = out and amount >= 9.89 and amount <= 14.29';

const setup = () => {
  let list = [series(), STEADY];
  const hideRise = () => {
    list = [series({ priceRise: null }), STEADY];
    return { ok: true };
  };
  return mockApi({
    'GET /api/recurring': () => list,
    'GET /api/settings/dashboard': { order: ['prices'], hidden: [], categories: [] },
    'PATCH /api/recurring/netflix': hideRise,
    'POST /api/recurring/suggestions/dismiss': hideRise,
  });
};

describe('the Price rises card', () => {
  it('says what went up and what that comes to, and updates the scheduled payment', async () => {
    const api = setup();
    const { user } = renderApp('/');
    const row = await screen.findByTestId('price-Netflix');
    expect(row).toHaveTextContent('Netflix went from £10.99 to £12.99');
    expect(row).toHaveTextContent(`£24.00 more a year. First paid on ${formatDate('2026-12-03')}.`);
    expect(screen.queryByTestId('price-Gym')).not.toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Update amount of Netflix' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Price rises' })).not.toBeInTheDocument();
    });
    expect(api.bodies('PATCH', '/api/recurring/netflix')).toEqual([{ amount: -1299, query: WIDER }]);

    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(api.bodies('PATCH', '/api/recurring/netflix').at(-1)).toEqual({ amount: -1099, query: series().query });
    });
  });

  it('forgets a rise that’s dismissed', async () => {
    const api = setup();
    const { user } = renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Dismiss Netflix' }));
    await waitFor(() => {
      expect(screen.queryByTestId('price-Netflix')).not.toBeInTheDocument();
    });
    expect(api.bodies('POST', '/api/recurring/suggestions/dismiss')).toEqual([{ key: 'price:netflix:-1299' }]);
  });
});

describe('usePriceRises', () => {
  it('has nothing to show until the scheduled payments arrive, then only the ones that went up', async () => {
    const hook = runHook(usePriceRises, { routes: { 'GET /api/recurring': [series(), STEADY] } });
    expect(hook.current().risen).toEqual([]);
    await waitFor(() => {
      expect(hook.current().risen.map((item) => item.series.name)).toEqual(['Netflix']);
    });
  });
});
