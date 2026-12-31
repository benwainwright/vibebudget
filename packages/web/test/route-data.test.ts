import { getCurrentMonth } from '@budget/core';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'bun:test';
import { prefetchPage } from '#src/queries/route-data.ts';
import { mockApi } from './support/harness.tsx';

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

  it('fetches the month to review', async () => {
    const api = mockApi({ 'GET /api/review': {} });
    await prefetchPage(new QueryClient(), '/review');
    expect(api.sent('GET', '/api/review')).toHaveLength(1);
  });

  it('fetches the latest history', async () => {
    const api = mockApi({ 'GET /api/history': { entries: [], next: null } });
    await prefetchPage(new QueryClient(), '/history');
    expect(api.sent('GET', '/api/history')).toHaveLength(1);
  });

  it('fetches this month’s budget, and the ones around it together', async () => {
    const api = mockApi({ 'GET /api/categories': [] });
    await prefetchPage(new QueryClient(), '/budget');
    expect(api.sent('GET', `/api/budget/${getCurrentMonth()}`)).toHaveLength(1);
    expect(api.sent('GET', '/api/budgets')).toHaveLength(1);
  });

  it('fetches nothing for a page with no data to fetch ahead', async () => {
    const api = mockApi({});
    await prefetchPage(new QueryClient(), '/settings/data');
    expect(api.requests).toHaveLength(0);
  });
});
