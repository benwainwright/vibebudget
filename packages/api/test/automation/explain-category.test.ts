import { describe, expect, it } from 'vitest';
import { between, fuzzy, seed, testApp } from '#test/support/automation-fixtures.ts';
import { queryOf } from '#test/support/query-of.ts';

describe('explaining a category', () => {
  it('says which schedule, rule or earlier payment to the payee gave a transaction its category', async () => {
    const { groceries, snacks, rent, spend } = await seed();
    await testApp.call('POST', '/rules', {
      name: 'Londis',
      query: queryOf([fuzzy('londis')]),
      categoryId: snacks,
    });
    await testApp.call('POST', '/recurring', {
      name: 'Big shop',
      frequency: 'weekly',
      anchorDate: '2026-12-01',
      categoryId: groceries,
      query: queryOf([between(5000, 10_000)]),
    });
    const shop = await spend('Londis', -6000);
    await testApp.call('POST', '/rules/apply');
    const shopWhy = await testApp.call.body('GET', `/transactions/${shop.id}/category-explanation`);
    expect(shopWhy).toMatchObject({
      categoryId: groceries,
      source: 'schedule',
      schedules: [{ name: 'Big shop', outcome: 'sets-category' }],
      rules: [{ name: 'Londis', outcome: 'schedule-first' }],
    });

    await spend('Corner Shop', -300, '2026-11-01');
    const earlier = await spend('Corner Shop', -300, '2026-11-02');
    await testApp.call('PATCH', `/transactions/${earlier.id}`, { categoryId: rent });
    const later = await spend('Corner Shop', -300, '2026-12-05');
    await testApp.call('PATCH', `/transactions/${later.id}`, { categoryId: snacks });
    const corner = await spend('corner shop', -300);
    await testApp.call('PATCH', `/transactions/${corner.id}`, { categoryId: rent });
    expect(
      await testApp.call.body('GET', `/transactions/${corner.id}/category-explanation`),
    ).toMatchObject({
      payeeCategoryId: rent,
      source: 'hand',
    });
    expect(
      await testApp.call.body('GET', `/transactions/${earlier.id}/category-explanation`),
    ).toMatchObject({
      payeeCategoryId: null,
    });
    expect(await testApp.call.status('GET', '/transactions/missing/category-explanation')).toBe(
      404,
    );
  });
});
