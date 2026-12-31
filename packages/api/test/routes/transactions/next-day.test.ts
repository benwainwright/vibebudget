import { afterEach, describe, expect, it, setSystemTime } from 'bun:test';
import { seed, testApp } from '#test/support/automation-fixtures.ts';
import { NOW } from '#test/support/now.ts';

const TODAY = '2026-12-14';
const NEXT_DAY = new Date('2026-12-15T12:00:00Z');

const setDay = (now: Date) => {
  setSystemTime(now);
  testApp.setNow(now);
};

const get = (path: string, etag = '') =>
  testApp.app.request(`/api${path}`, { headers: { authorization: `Bearer ${testApp.call.token}`, 'if-none-match': etag } });

const getAgainNextDay = async (path: string) => {
  setDay(NOW);
  const first = await get(path);
  const etag = first.headers.get('etag') as string;
  expect(await get(path, etag)).toHaveProperty('status', 304);
  setDay(NEXT_DAY);
  return { first: await first.json(), next: await get(path, etag) };
};

afterEach(() => {
  setSystemTime();
});

describe('what was read yesterday', () => {
  it('is searched again, as “today” is another day', async () => {
    const { spend } = await seed();
    const { id } = await spend('Shop', -100, TODAY);
    const { first, next } = await getAgainNextDay(`/transactions?q=${encodeURIComponent('date = today')}`);
    expect(first).toMatchObject({ items: [{ id }] });
    expect(next.status).toBe(200);
    expect(await next.json()).toMatchObject({ items: [] });
  });

  it('is kept when it’s a list without a search', async () => {
    const { spend } = await seed();
    await spend('Shop', -100, TODAY);
    const { next } = await getAgainNextDay('/transactions');
    expect(next.status).toBe(304);
  });

  it('is explained again, as a rule can be about today', async () => {
    const { snacks, spend } = await seed();
    await testApp.call.body('POST', '/rules', { name: 'Today', query: 'date = today', categoryId: snacks });
    const { id } = await spend('Shop', -100, TODAY);
    const { first, next } = await getAgainNextDay(`/transactions/${id}/category-explanation`);
    expect(first).toMatchObject({ rules: [{ name: 'Today' }] });
    expect(next.status).toBe(200);
    expect(await next.json()).toMatchObject({ rules: [] });
  });
});
