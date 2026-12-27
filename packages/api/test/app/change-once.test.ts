import { CHANGE_KEY_HEADER, STILL_SAVING } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';

const LATER = new Date('2026-12-14T09:30:00Z');

const sender = async () => {
  const { token } = await testApp.signIn('secret');
  return async ({
    path,
    key,
    json,
    method = 'POST',
  }: {
    path: string;
    key: string;
    json?: unknown;
    method?: string;
  }) => {
    const response = await testApp.app.request(`/api${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        [CHANGE_KEY_HEADER]: key,
      },
      ...(json !== undefined && { body: JSON.stringify(json) }),
    });
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };
};

const groupNames = async () => {
  const { groups } = await testApp.call.body('GET', '/categories');
  return groups.map(({ name }) => name);
};

describe('a change sent with a key', () => {
  it('is made only once, with the same answer each time', async () => {
    const send = await sender();
    const first = await send({ path: '/groups', key: 'one', json: { name: 'Bills' } });
    expect(first.status).toBe(201);
    expect(await send({ path: '/groups', key: 'one', json: { name: 'Bills' } })).toEqual(first);
    expect(await groupNames()).toEqual(['Bills']);
    await send({ path: '/groups', key: 'two', json: { name: 'Bills' } });
    expect(await groupNames()).toEqual(['Bills', 'Bills']);
  });

  it('moves money once, however often it arrives', async () => {
    const { rent, power } = await seedBudget();
    const send = await sender();
    await testApp.call('PUT', `/budget/2026-12/categories/${rent.id}`, { amount: 5000 });
    const move = {
      path: '/budget/2026-12/move',
      key: 'move',
      json: { fromCategoryId: rent.id, toCategoryId: power.id, amount: 1000 },
    };
    await send(move);
    await send(move);
    const budget = await testApp.call.body('GET', '/budget/2026-12');
    const assigned = budget.groups
      .flatMap(({ categories }) => categories)
      .map((line) => [line.name, line.assigned]);
    expect(assigned).toEqual(
      expect.arrayContaining([
        ['Rent', 4000],
        ['Power', 1000],
      ]),
    );
  });

  it('can be sent again after being refused', async () => {
    const send = await sender();
    expect(await send({ path: '/groups', key: 'one', json: { name: '' } })).toHaveProperty(
      'status',
      400,
    );
    expect(await send({ path: '/groups', key: 'one', json: { name: 'Bills' } })).toHaveProperty(
      'status',
      201,
    );
  });

  it('waits for the first to finish, unless that has taken far too long', async () => {
    const send = await sender();
    await testApp.repository.receivedChanges.isNew('one', new Date('2026-12-14T09:29:00Z'));
    testApp.setNow(LATER);
    const change = { path: '/groups', key: 'one', json: { name: 'Bills' } };
    expect(await send(change)).toMatchObject({ status: 409, body: { code: STILL_SAVING } });
    testApp.setNow(new Date('2026-12-14T09:36:00Z'));
    expect(await send(change)).toHaveProperty('status', 201);
  });

  it('is forgotten after three months', async () => {
    const send = await sender();
    const change = { path: '/groups', key: 'one', json: { name: 'Bills' } };
    await send(change);
    testApp.setNow(new Date('2027-04-01T09:00:00Z'));
    await testApp.repository.receivedChanges.isNew('another', new Date('2027-04-01T09:00:00Z'));
    expect(await testApp.repository.receivedChanges.answerTo('one')).toBeNull();
  });

  it('makes no difference to reading', async () => {
    const send = await sender();
    await send({ path: '/categories', key: 'one', method: 'GET' });
    expect(await testApp.repository.receivedChanges.isNew('one', LATER)).toBe(true);
  });
});
