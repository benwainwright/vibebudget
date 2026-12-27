import { currentMonth } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { prefetchPage } from '#src/queries/route-data.ts';
import { account, mockApi, pendingPayment } from './support/harness.tsx';

describe('fetching a page’s data before it opens', () => {
  it('fetches what the page shows', async () => {
    const api = mockApi({ 'GET /api/payees': [] });
    await prefetchPage(new QueryClient(), '/settings/payees');
    expect(api.sent('GET', '/api/payees')).toHaveLength(1);
  });

  it('works out the forecast the page starts with', async () => {
    const api = mockApi({ 'GET /api/scenarios': [], 'GET /api/reports/forecast': {} });
    await prefetchPage(new QueryClient(), '/forecast');
    expect(api.sent('GET', '/api/reports/forecast').map(({ query }) => query.toString())).toEqual(['months=12']);
  });

  it('fetches the payments coming up in the next month', async () => {
    const api = mockApi({ 'GET /api/recurring/upcoming': [] });
    await prefetchPage(new QueryClient(), '/scheduled/coming-up');
    expect(api.sent('GET', '/api/recurring/upcoming')).toHaveLength(1);
  });

  it('fetches the latest history', async () => {
    const api = mockApi({ 'GET /api/history': { entries: [], next: null } });
    await prefetchPage(new QueryClient(), '/history');
    expect(api.sent('GET', '/api/history')).toHaveLength(1);
  });

  it('fetches this month’s budget, and the ones around it together', async () => {
    const api = mockApi({ 'GET /api/categories': [] });
    await prefetchPage(new QueryClient(), '/budget');
    expect(api.sent('GET', `/api/budget/${currentMonth()}`)).toHaveLength(1);
    expect(api.sent('GET', '/api/budgets')).toHaveLength(1);
  });

  it('knows each account’s pending payments, without asking for them one account at a time', async () => {
    const payment = pendingPayment();
    const api = mockApi({
      'GET /api/accounts': [account(), account({ id: 'acc-2' })],
      'GET /api/pending': [payment],
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/tags': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/recurring': [],
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['pending', 'acc-2'], ['already known']);
    await prefetchPage(queryClient, '/transactions');
    expect(queryClient.getQueryData(['pending', 'acc-1'])).toEqual([payment]);
    expect(queryClient.getQueryData(['pending', 'acc-2'])).toEqual(['already known']);
    expect(api.sent('GET', '/api/pending')).toHaveLength(1);
  });

  it('fetches nothing for a page with no data to fetch ahead', async () => {
    const api = mockApi({});
    await prefetchPage(new QueryClient(), '/settings/data');
    expect(api.requests).toHaveLength(0);
  });

  it('replaces an account’s pending payments that are out of date, as of when they were all fetched', async () => {
    const payment = pendingPayment();
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/pending': [payment],
      'GET /api/transactions': { items: [], nextCursor: null },
      'GET /api/tags': [],
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/recurring': [],
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(['pending', 'acc-1'], ['settled since']);
    await queryClient.invalidateQueries({ queryKey: ['pending'] });
    await prefetchPage(queryClient, '/transactions');
    expect(queryClient.getQueryData(['pending', 'acc-1'])).toEqual([payment]);
    expect(queryClient.getQueryState(['pending', 'acc-1'])?.dataUpdatedAt).toBe(
      queryClient.getQueryState(['pending', 'all'])?.dataUpdatedAt,
    );
  });
});
