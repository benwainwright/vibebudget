import { DASHBOARD_SECTIONS } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { testApp } from '#test/support/review-fixes-fixtures.ts';

describe('home page layout', () => {
  it('starts with every section, saves a new order, and adds sections it didn’t know about at the end', async () => {
    const first = await testApp.call.body('GET', '/settings/dashboard');
    expect(first).toEqual({ order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] });
    const saved = await testApp.call('PUT', '/settings/dashboard', {
      order: ['forecast', 'accounts'],
      hidden: ['bills'],
      categories: ['c1'],
    });
    expect(saved.body.order.slice(0, 3)).toEqual(['forecast', 'accounts', 'waiting']);
    expect(saved.body.order).toHaveLength(DASHBOARD_SECTIONS.length);
    expect(saved.body).toMatchObject({ hidden: ['bills'], categories: ['c1'] });
    await testApp.repository.settings.setSetting('dashboard', {
      order: ['gone', 'summary'],
      hidden: ['gone'],
      categories: [],
    });
    expect(await testApp.call.body('GET', '/settings/dashboard')).toMatchObject({ hidden: [] });
    expect(await testApp.call.body('GET', '/settings/dashboard')).toHaveProperty(
      'order[0]',
      'summary',
    );
    expect(
      await testApp.call.status('PUT', '/settings/dashboard', {
        order: ['nope'],
        hidden: [],
        categories: [],
      }),
    ).toBe(400);
  });
});
