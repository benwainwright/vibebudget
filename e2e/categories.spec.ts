import { expect, test, type Page } from '@playwright/test';
import { Api, option, signedIn } from './support.ts';

// Keeping categories tidy: renaming, reordering, moving between groups,
// hiding, and deleting with somewhere for their money to go.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 500);
  const ids = await api.categories({ Bills: ['Rent', 'Phone'], Everyday: ['Groceries', 'Takeaway'], Old: ['Gym'] });
  await api.assign(ids.Takeaway as string, 40);
  await api.transaction(id, 'Pizza place', -15, { categoryId: ids.Takeaway });
  page = await signedIn(browser, api);
  await page.goto('/categories');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const names = (group: string) =>
  page
    .getByTestId(`group-${group}`)
    .getByTestId(/^category-/)
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-testid')?.slice('category-'.length)));
const groupOrder = () =>
  page.getByTestId(/^group-/).evaluateAll((cards) => cards.map((card) => card.getAttribute('data-testid')?.slice(6)));
/** The delete popover that's open, of the ones the page has made. */
const confirm = (text: string) => page.locator('.ant-popover').filter({ hasText: text });

test('renames a category and a group', async () => {
  const name = page.getByLabel('Name of Phone');
  await name.fill('Mobile');
  await name.press('Enter');
  await expect(page.getByLabel('Name of Mobile')).toHaveValue('Mobile');
  const group = page.getByLabel('Name of Everyday');
  await group.fill('Day to day');
  await group.press('Enter');
  await expect(page.getByTestId('group-Day to day')).toBeVisible();
});

test('reorders categories and groups', async () => {
  await page.getByRole('button', { name: 'Move Mobile up' }).click();
  await expect.poll(() => names('Bills')).toEqual(['Mobile', 'Rent']);
  await page.getByRole('button', { name: 'Move Day to day up' }).click();
  await expect.poll(groupOrder).toEqual(['Day to day', 'Bills', 'Old']);
  // The budget shows them in the same order.
  await page.getByRole('link', { name: 'Budget' }).first().click();
  await expect(page.getByTestId(/^group-/).first()).toHaveAttribute('data-testid', 'group-Day to day');
  await page.getByRole('link', { name: 'Categories', exact: true }).first().click();
});

test('moves a category to another group', async () => {
  await page.getByLabel('Group of Gym').click();
  await option(page, 'Day to day').click();
  await expect.poll(() => names('Day to day')).toContain('Gym');
});

test('hides a category from the budget, and shows it again', async () => {
  await page.getByLabel('Hide Rent').click();
  await expect(page.getByLabel('Hide Rent')).toBeChecked();
  await page.getByRole('link', { name: 'Budget' }).first().click();
  await expect(page.getByTestId('category-Mobile')).toBeVisible();
  await expect(page.getByTestId('category-Rent')).toHaveCount(0);
  await page.getByRole('link', { name: 'Categories', exact: true }).first().click();
  await page.getByLabel('Hide Rent').click();
  await expect(page.getByLabel('Hide Rent')).not.toBeChecked();
});

test('deletes a category, moving its transactions and money to another', async () => {
  await page.getByRole('button', { name: 'Delete Takeaway' }).click();
  const popover = confirm('Delete Takeaway?');
  await popover.getByLabel('Move its transactions and money to').click();
  await option(page, 'Groceries').click();
  await popover.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('category-Takeaway')).toHaveCount(0);

  await page.getByRole('link', { name: 'Budget' }).first().click();
  await expect(page.getByTestId('category-Groceries').getByTestId('available')).toHaveText('£25.00');
  await page.getByRole('link', { name: 'Categories', exact: true }).first().click();
});

test('deletes an empty group', async () => {
  await page.getByRole('button', { name: 'Delete Old' }).click();
  await confirm('Delete Old and its 0 categories?').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByTestId('group-Old')).toHaveCount(0);
});
