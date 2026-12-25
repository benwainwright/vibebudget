import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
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

  it('fetches nothing for a page with no data to fetch ahead', async () => {
    const api = mockApi({});
    await prefetchPage(new QueryClient(), '/settings/data');
    expect(api.requests).toHaveLength(0);
  });
});
