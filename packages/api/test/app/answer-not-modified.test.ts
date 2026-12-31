import { hasText } from '@budget/core';
import { describe, expect, it } from 'bun:test';
import { testApp } from '#test/support/app-fixtures.ts';
import { createTestApp, type TestApp } from '#test/support/test-app.ts';

async function signedIn(app: TestApp) {
  const login = await app.app.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'secret' }),
  });
  const { token } = (await login.json()) as { token: string };
  return (path: string, etag?: string) =>
    app.app.request(path, { headers: { authorization: `Bearer ${token}`, ...(hasText(etag) && { 'if-none-match': etag }) } });
}

const firstAnswer = async () => {
  const get = await signedIn(testApp);
  const first = await get('/api/dashboard');
  const etag = first.headers.get('etag') as string;
  return { first, get, etag };
};

describe('browser caching', () => {
  it('answers "not modified" until the data or the day changes, from the app or the bank alike', async () => {
    const { first, get, etag } = await firstAnswer();
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('private, no-cache');
    const unchanged = await get('/api/dashboard', etag);
    expect(unchanged.status).toBe(304);
    expect(await unchanged.text()).toBe('');
    expect(await get('/api/recurring/suggestions?scope=recent')).toHaveProperty('status', 200);
    expect(await get('/api/dashboard', etag)).toHaveProperty('status', 304);
  });

  it('answers in full again once something has changed', async () => {
    const { get, etag } = await firstAnswer();
    await testApp.call('POST', '/groups', { name: 'Bills' });
    const afterChange = await get('/api/dashboard', etag);
    expect(afterChange.status).toBe(200);
    const next = afterChange.headers.get('etag') as string;
    expect(next).not.toBe(etag);
  });

  it('answers in full again after an import, keeping account balances across midnight', async () => {
    const get = await signedIn(testApp);
    const account = await testApp.call.body('POST', '/accounts', { name: 'Current', type: 'current' });
    const { headers } = await get('/api/accounts');
    const before = headers.get('etag') as string;
    await testApp.repository.imports.importTransactions(account.id, [
      { importId: 'w1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' },
    ]);
    const afterImport = await get('/api/accounts', before);
    expect(afterImport.status).toBe(200);
    const accountsEtag = afterImport.headers.get('etag') as string;

    testApp.setNow(new Date('2026-12-15T09:00:00Z'));
    expect(await get('/api/accounts', accountsEtag)).toHaveProperty('status', 304);
  });

  it('reads payees and their duplicates again only once something they show has changed', async () => {
    const get = await signedIn(testApp);
    const paths = ['/api/payees', '/api/payees/similar'];
    const etags = async () =>
      Promise.all(
        paths.map(async (path) => {
          const { headers } = await get(path);
          return headers.get('etag') as string;
        }),
      );
    const statuses = async (known: string[]) =>
      Promise.all(
        paths.map(async (path, index) => {
          const { status } = await get(path, known.at(index));
          return status;
        }),
      );
    const account = await testApp.call.body('POST', '/accounts', { name: 'Current', type: 'current' });
    const changes = [
      () =>
        testApp.repository.imports.importTransactions(account.id, [
          { importId: 'p1', date: '2026-12-14', amount: -500, payee: 'Cafe', memo: '' },
        ]),
      () => testApp.call('PUT', '/payees/tags', { payee: 'Cafe', tags: ['treats'] }),
      () => testApp.call('POST', '/payees/not-same', { payees: ['Cafe', 'Cafes'] }),
      () => testApp.call('POST', '/payees/merge', { payees: ['Cafe'], name: 'Coffee', addRules: true }),
    ];
    for (const [index, change] of changes.entries()) {
      const known = await etags();
      expect(await statuses(known)).toEqual([304, 304]);
      await change();
      expect(await statuses(known)).toEqual([index === 2 ? 304 : 200, 200]);
    }
  });

  it('tags successful reads and leaves validation and authentication errors untagged', async () => {
    const get = await signedIn(testApp);
    const { headers } = await get('/api/budget/2026-12');
    expect(headers.get('etag')).toMatch(/^W\/"/);
    const { headers: updatedHeaders } = await get('/api/transactions');
    expect(updatedHeaders.get('etag')).toMatch(/^W\/"/);
    const { headers: laterHeaders } = await get('/api/budget/2026-13');
    expect(laterHeaders.get('etag')).toBeNull();
    const { headers: latestHeaders } = await testApp.app.request('/api/dashboard');
    expect(latestHeaders.get('etag')).toBeNull();
  });

  it('invalidates the forecast for budget changes but keeps unrelated data cached', async () => {
    const get = await signedIn(testApp);
    const path = '/api/reports/forecast?months=3';
    const tagResponse = await get(path);
    const tag = tagResponse.headers.get('etag') as string;
    const accountsResponse = await get('/api/accounts');
    const accounts = accountsResponse.headers.get('etag') as string;
    await testApp.call('PUT', '/payees/tags', { payee: 'Cafe', tags: ['food'] });
    expect(await get(path, tag)).toHaveProperty('status', 304);
    await testApp.call('POST', '/groups', { name: 'Bills' });
    expect(await get(path, tag)).toHaveProperty('status', 200);
    expect(await get('/api/accounts', accounts)).toHaveProperty('status', 304);
  });

  it.each(['/api/pots', '/api/pots/all'])('always reads %s without issuing a validator', async (path) => {
    const get = await signedIn(testApp);
    const response = await get(path, 'W/"previous"');
    expect(response.status).toBe(200);
    expect(response.headers.get('etag')).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('never answers "not modified" to another deployment', async () => {
    const other = await createTestApp({ buildId: 'dpl_2' });
    const { headers } = await (await signedIn(other))('/api/dashboard');
    expect(headers.get('etag')).toMatch(/^W\/"dpl_2\./);
  });
});
