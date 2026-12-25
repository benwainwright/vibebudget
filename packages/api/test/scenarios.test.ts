import { EMPTY_OVERLAY, INCOME_CATEGORY_ID } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestApp } from './helpers.ts';

let testApp: Awaited<ReturnType<typeof createTestApp>>;
let food: string;
beforeEach(async () => {
  testApp = await createTestApp();
  const group = (await testApp.call('POST', '/groups', { name: 'Everyday' })).body;
  food = (await testApp.call('POST', '/categories', { groupId: group.id, name: 'Food' })).body.id;
  await testApp.call('POST', '/accounts', { name: 'Current', type: 'current', startingBalance: 100_000 });
  await testApp.call('PUT', `/budget/2026-12/categories/${food}/target`, { amount: 5000 });
});
afterEach(() => testApp.close());

const payment = { id: 'p', name: 'Bonus', amount: 70_000, frequency: 'once', date: '2027-01-10', categoryId: INCOME_CATEGORY_ID };
const make = (overlay: Record<string, unknown> = {}, name = 'New job') =>
  testApp.call('POST', '/scenarios', { name, overlay: { ...EMPTY_OVERLAY, ...overlay } });

const ledger = (forecast: { events: { name: string; amount: number }[] }) => forecast.events.map((event) => [event.name, event.amount]);

describe('scenarios', () => {
  it('keeps them, changes them and deletes them', async () => {
    const made = await make({ payments: [payment] });
    expect(made).toMatchObject({ status: 201, body: { name: 'New job', overlay: { payments: [{ ...payment, until: null }] } } });
    await make({}, 'Bigger flat');
    const { id } = made.body;
    const saved = { name: 'Better job', overlay: EMPTY_OVERLAY };
    expect(await testApp.call('PUT', `/scenarios/${String(id)}`, saved)).toEqual({ status: 200, body: { id, ...saved } });
    expect((await testApp.call('GET', '/scenarios')).body.map((each: { name: string }) => each.name)).toEqual([
      'Better job',
      'Bigger flat',
    ]);
    expect((await testApp.call('DELETE', `/scenarios/${String(id)}`)).status).toBe(200);
    expect((await testApp.call('GET', '/scenarios')).body).toHaveLength(1);
  });

  it('says when there is no such scenario, or it makes no sense', async () => {
    expect((await testApp.call('PUT', '/scenarios/none', { name: 'A', overlay: EMPTY_OVERLAY })).status).toBe(404);
    expect((await testApp.call('DELETE', '/scenarios/none')).status).toBe(404);
    expect((await testApp.call('GET', '/reports/forecast?scenario=none')).status).toBe(404);
    expect((await make({}, ' ')).status).toBe(400);
  });

  it('gives the budget and schedules it is laid over', async () => {
    const { body } = await testApp.call('GET', '/scenarios/base');
    expect(body).toMatchObject({ today: '2026-12-14', recurring: [], budget: { categories: [{ id: food }], targets: [{ amount: 5000 }] } });
  });

  it('forecasts it without touching the budget', async () => {
    const before = (await testApp.call('GET', '/scenarios/base')).body;
    const real = (await testApp.call('GET', '/reports/forecast?months=1')).body;
    const { id } = (await make({ payments: [payment], targets: [{ categoryId: food, month: '2027-01', amount: 9000 }] })).body;
    const { body } = await testApp.call('GET', `/reports/forecast?months=1&scenario=${String(id)}`);
    expect(ledger(real)).toEqual([
      ['Food', -5000],
      ['Food', 0],
    ]);
    expect(ledger(body)).toEqual([
      ['Food', -5000],
      ['Bonus', 70_000],
      ['Food', -9000],
    ]);
    expect((await testApp.call('GET', '/scenarios/base')).body).toEqual(before);
    expect((await testApp.call('GET', '/reports/forecast?months=1')).body).toEqual(real);
  });

  it('counts a change to one as a change to the forecast', async () => {
    const before = await testApp.repository.copies.dataVersion();
    await make();
    expect(await testApp.repository.copies.dataVersion()).not.toBe(before);
  });

  it('goes with an export', async () => {
    await make({ payments: [payment] });
    const { body } = await testApp.call('GET', '/export');
    expect(body.tables.scenarios).toHaveLength(1);
    expect((await testApp.call('POST', '/import', body)).status).toBe(200);
    expect((await testApp.call('GET', '/scenarios')).body).toMatchObject([{ name: 'New job' }]);
  });
});
