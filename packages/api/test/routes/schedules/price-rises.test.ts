import { describe, expect, it } from 'bun:test';
import { seed, testApp } from '#test/support/automation-fixtures.ts';

const seedNetflix = async (query = 'payee ~ netflix') => {
  const { spend } = await seed();
  await spend('Netflix', -1099, '2026-10-03');
  await spend('Netflix', -1099, '2026-11-03');
  await spend('Netflix', -1299, '2026-12-03');
  return testApp.call.body('POST', '/recurring', {
    name: 'Netflix',
    frequency: 'monthly',
    amount: -1099,
    anchorDate: '2026-10-03',
    query,
  });
};

const readRise = async () => {
  const [series] = await testApp.call.body('GET', '/recurring');
  return series?.priceRise;
};

const countRises = async () => {
  const { prices } = await testApp.call.body('GET', '/notifications/counts');
  return prices;
};

describe('a scheduled payment that costs more than it did', () => {
  it('is pointed out until its amount is updated', async () => {
    const { id } = await seedNetflix();
    expect(await readRise()).toEqual({ was: -1099, now: -1299, since: '2026-12-03', yearly: 2400 });
    expect(await countRises()).toBe(1);
    await testApp.call('PATCH', `/recurring/${id}`, { amount: -1299 });
    expect(await readRise()).toBeNull();
    expect(await countRises()).toBe(0);
  });

  it('is pointed out when the new price is too dear to be recognised, and linked once updated', async () => {
    const { id } = await seedNetflix('payee ~ netflix and direction = out and amount >= 9.89 and amount <= 12.09');
    expect(await readRise()).toEqual({ was: -1099, now: -1299, since: '2026-12-03', yearly: 2400 });
    expect(await countRises()).toBe(1);
    await testApp.call('PATCH', `/recurring/${id}`, {
      amount: -1299,
      query: 'payee ~ netflix and direction = out and amount >= 9.89 and amount <= 14.29',
    });
    const [series] = await testApp.call.body('GET', '/recurring');
    expect(series).toMatchObject({ priceRise: null, matched: 3 });
    expect(await countRises()).toBe(0);
  });

  it('isn’t pointed out once dismissed', async () => {
    const { id } = await seedNetflix();
    await testApp.call('POST', '/recurring/suggestions/dismiss', { key: `price:${id}:-1299` });
    expect(await readRise()).toBeNull();
    expect(await countRises()).toBe(0);
  });
});
