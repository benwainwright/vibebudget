import { describe, expect, it } from 'vitest';
import { seedBudget, testApp } from '#test/support/app-fixtures.ts';

describe('categories', () => {
  it('creates, lists, renames, hides and deletes groups and categories', async () => {
    const { bills, fun, rent, games } = await seedBudget();
    expect(fun.sortOrder).toBe(bills.sortOrder + 1);

    let listed = await testApp.call.body('GET', '/categories');
    expect(listed.groups.map((group) => group.name)).toEqual(['Bills', 'Fun']);
    expect(listed.categories).toHaveLength(3);

    expect(await testApp.call.body('PATCH', `/groups/${fun.id}`, { name: 'Wants' })).toHaveProperty(
      'name',
      'Wants',
    );
    expect(
      await testApp.call.body('PATCH', `/categories/${rent.id}`, {
        hidden: true,
        name: 'Mortgage',
      }),
    ).toMatchObject({
      hidden: true,
      name: 'Mortgage',
    });
    expect(
      await testApp.call.body('PATCH', `/categories/${games.id}`, { groupId: bills.id }),
    ).toHaveProperty('groupId', bills.id);

    expect(await testApp.call.status('DELETE', `/categories/${rent.id}`)).toBe(200);
    expect(await testApp.call.status('DELETE', `/groups/${bills.id}`)).toBe(200);
    listed = await testApp.call.body('GET', '/categories');
    expect(listed.groups.map((group) => group.name)).toEqual(['Wants']);
    expect(listed.categories).toHaveLength(0);
  });

  it('returns 404 for unknown groups and categories', async () => {
    expect(
      await testApp.call.status('POST', '/categories', { groupId: 'missing', name: 'X' }),
    ).toBe(404);
    expect(await testApp.call.status('PATCH', '/groups/missing', { name: 'X' })).toBe(404);
    expect(await testApp.call.status('DELETE', '/groups/missing')).toBe(404);
    expect(await testApp.call.status('PATCH', '/categories/missing', { name: 'X' })).toBe(404);
    expect(await testApp.call.status('PATCH', '/categories/missing', { groupId: 'missing' })).toBe(
      404,
    );
    expect(await testApp.call.status('DELETE', '/categories/missing')).toBe(404);
  });

  it('rejects malformed JSON', async () => {
    const response = await testApp.app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });
    expect(response.status).toBe(400);
  });

  it('validates input', async () => {
    const response = await testApp.call('POST', '/groups', { name: ' '.repeat(3) });
    expect(response.status).toBe(400);
  });
});
