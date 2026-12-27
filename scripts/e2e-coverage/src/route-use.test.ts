import { describe, expect, it } from 'vitest';
import { sortByUse } from './route-use.ts';

const routes = [
  { method: 'GET', path: '/api/transactions/export' },
  { method: 'GET', path: '/api/transactions/:id' },
  { method: 'DELETE', path: '/api/transactions/:id' },
  { method: 'ALL', path: '/api/mcp' },
];

describe('sorting the API’s routes by who called them', () => {
  it('tells apart those the browser called, those only something else called, and the rest', () => {
    const requests = [
      { method: 'GET', path: '/api/transactions/12', isFromBrowser: false },
      { method: 'GET', path: '/api/transactions/34', isFromBrowser: true },
      { method: 'POST', path: '/api/mcp', isFromBrowser: false },
      { method: 'GET', path: '/api/nowhere', isFromBrowser: true },
    ];

    expect(sortByUse(routes, requests)).toEqual({
      byBrowser: ['GET /api/transactions/:id'],
      byOthers: ['ALL /api/mcp'],
      never: ['GET /api/transactions/export', 'DELETE /api/transactions/:id'],
    });
  });

  it('gives a request to the first route that takes it, as the API does', () => {
    const { byBrowser } = sortByUse(routes, [
      { method: 'GET', path: '/api/transactions/export', isFromBrowser: true },
    ]);
    expect(byBrowser).toEqual(['GET /api/transactions/export']);
  });
});
