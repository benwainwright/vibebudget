import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Keeping categories tidy: renaming, reordering, moving between groups,
// hiding, and deleting with somewhere for their money to go.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 500);
  const ids = await api.categories({ Bills: ['Rent', 'Phone'], Everyday: ['Groceries', 'Takeaway'], Old: ['Gym'] });
  await api.assign(ids.Takeaway as string, 40);
  await api.transaction(id, 'Pizza place', -15, { categoryId: ids.Takeaway });
  app = await App.signedIn(browser, api);
  await app.categories.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('renames a category and a group', async () => {
  const { categories } = app;
  await categories.rename('Phone', 'Mobile');
  await expect(categories.name('Mobile')).toHaveValue('Mobile');
  await categories.rename('Everyday', 'Day to day');
  await expect(categories.group('Day to day')).toBeVisible();
});

test('reorders categories and groups', async () => {
  const { categories, shell } = app;
  await categories.moveUp('Mobile');
  await expect.poll(() => categories.categories('Bills')).toEqual(['Mobile', 'Rent']);
  await categories.moveUp('Day to day');
  await expect.poll(() => categories.groups()).toEqual(['Day to day', 'Bills', 'Old']);
  // The budget shows them in the same order.
  await shell.go('Budget');
  await expect(app.budget.firstGroup).toHaveAttribute('data-testid', 'group-Day to day');
  await shell.goToSetting('Categories');
});

test('moves a category to another group', async () => {
  await app.categories.moveToGroup('Gym', 'Day to day');
  await expect.poll(() => app.categories.categories('Day to day')).toContain('Gym');
});

test('hides a category from the budget, and shows it again', async () => {
  const { categories, budget, shell } = app;
  await categories.hidden('Rent').click();
  await expect(categories.hidden('Rent')).toBeChecked();
  await shell.go('Budget');
  await expect(budget.category('Mobile')).toBeVisible();
  await expect(budget.category('Rent')).toHaveCount(0);
  await shell.goToSetting('Categories');
  await categories.hidden('Rent').click();
  await expect(categories.hidden('Rent')).not.toBeChecked();
});

test('deletes a category, moving its transactions and money to another', async () => {
  const { categories, budget, shell } = app;
  await categories.deleteCategory('Takeaway', 'Groceries');
  await expect(categories.category('Takeaway')).toHaveCount(0);
  await shell.go('Budget');
  await expect(budget.available('Groceries')).toHaveText('£25.00');
  await shell.goToSetting('Categories');
});

test('deletes a group with categories in it, moving what they had to another', async () => {
  const { categories, budget, shell } = app;
  const { categories: before } = await api.call<{ categories: { id: string; name: string }[] }>('GET', '/categories');
  await api.assign(before.find((category) => category.name === 'Mobile')!.id, 12);
  await categories.deleteGroup('Bills', 2, 'Groceries');
  await expect(categories.group('Bills')).toHaveCount(0);
  await shell.go('Budget');
  await expect(budget.available('Groceries')).toHaveText('£37.00');
  await expect(budget.category('Mobile')).toHaveCount(0);
  await shell.goToSetting('Categories');
});

test('deletes an empty group', async () => {
  await app.categories.deleteGroup('Old');
  await expect(app.categories.group('Old')).toHaveCount(0);
});
