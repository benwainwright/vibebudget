import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Changing categories and groups without leaving the budget: adding, renaming,
// moving, hiding and choosing pots.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  await api.linkBank('monzo');
  await api.categories({ Bills: ['Rent', 'Phone', 'Water'], Everyday: ['Groceries'] });
  app = await App.signedIn(browser, api);
  await app.budget.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('adds a group, and a category in it', async () => {
  const { budget } = app;
  await budget.addGroup('Treats');
  await budget.addCategory('Treats', 'Cinema');
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema']);
});

test('renames a category and a group', async () => {
  const { budget } = app;
  await budget.rename('Phone', 'Mobile');
  await expect(budget.category('Mobile')).toBeVisible();
  await budget.rename('Everyday', 'Day to day');
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Day to day', 'Treats']);
});

test('hides a category, and moves another past it', async () => {
  const { budget } = app;
  await budget.hide('Mobile');
  await expect(budget.category('Mobile')).toHaveCount(0);
  await budget.moveUp('Water');
  await expect.poll(() => budget.categories('Bills')).toEqual(['Water', 'Rent']);
  await budget.show('Mobile');
  await expect.poll(() => budget.categories('Bills')).toEqual(['Water', 'Mobile', 'Rent']);
});

test('moves a category to another group, by dragging it or from its panel', async () => {
  const { budget } = app;
  await budget.dragOnto('Rent', 'Groceries');
  await expect.poll(() => budget.categories('Day to day')).toContain('Rent');
  const panel = await budget.edit('Water');
  await budget.pick(panel, 'Group', 'Treats');
  await budget.save(panel);
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema', 'Water']);
});

test('moves a group', async () => {
  const { budget } = app;
  await budget.moveUp('Treats');
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Treats', 'Day to day']);
  // The server has kept it all.
  await app.reload();
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Treats', 'Day to day']);
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema', 'Water']);
});

test('keeps a category in a pot', async () => {
  const { budget } = app;
  const { pots } = await api.call<{ pots: { id: string; name: string }[] }>('GET', '/pots');
  const pot = pots[0]!;
  await budget.keepInPot('Cinema', pot.name);
  await expect
    .poll(async () => {
      const { categories } = await api.call<{ categories: { name: string; potId: string | null }[] }>('GET', '/categories');
      return categories.find((category) => category.name === 'Cinema')?.potId;
    })
    .toBe(pot.id);
});

test('deletes a category, moving its money to another, and then its group', async () => {
  const { budget } = app;
  await budget.assign('Cinema', '40');
  await budget.assign('Water', '12');
  await expect(budget.available('Water')).toHaveText('£12.00');
  await budget.delete('Cinema', 'Delete Cinema?', 'Groceries');
  await expect(budget.category('Cinema')).toHaveCount(0);
  await expect(budget.available('Groceries')).toHaveText('£40.00');
  await budget.delete('Treats', 'Delete Treats and its 1 category?', 'Groceries');
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Day to day']);
  await expect(budget.available('Groceries')).toHaveText('£52.00');
});
