import { expect, test, type Page } from '@playwright/test';
import { Api, notice, pick, signedIn } from './support.ts';

// Rules: previewing what one matches, saving and applying it to what's
// already there, turning one off, editing, reordering and deleting.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;
let current: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 200)).id;
  ids = await api.categories({ Everyday: ['Eating out', 'Fuel'] });
  await api.transaction(current, 'Costa Coffee', -3);
  await api.transaction(current, 'COSTA LTD', -2.5);
  await api.transaction(current, 'Shell', -40);
  page = await signedIn(browser, api);
  await page.goto('/rules');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

const rule = (name: string) => page.getByTestId(`rule-${name}`);
const ruleNames = () => page.getByTestId(/^rule-/).evaluateAll((rows) => rows.map((row) => row.getAttribute('data-testid')?.slice(5)));

test('previews what a new rule matches, then saves and applies it', async () => {
  await page.getByRole('button', { name: 'Add rule' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add rule' });
  await dialog.getByLabel('Name').fill('Coffee');
  await dialog.getByTestId('condition-0').getByLabel('Text').fill('costa');
  await dialog.getByRole('button', { name: 'Preview matches' }).click();
  await expect(dialog.getByTestId('match-count')).toHaveText('Matches 2 saved transactions');
  await dialog.getByLabel('Change payee to').fill('Costa');
  await pick(page, dialog, 'Set category to', 'Eating out');
  await dialog.getByRole('button', { name: 'Save and apply' }).click();
  await expect(notice(page, 'Categorised 2 transactions, renamed 2')).toBeVisible();
  await expect(rule('Coffee')).toContainText('Renames to Costa');

  await page.goto(`/transactions?accountId=${current}`);
  await expect(page.getByTestId('transaction-Costa')).toHaveCount(2);
  await expect(page.getByTestId('transaction-Costa').first().getByLabel('Category for Costa')).toHaveValue('Eating out');
  await page.goto('/rules');
});

test('applies saved rules to transactions without a category', async () => {
  await api.call('POST', '/rules', {
    name: 'Fuel',
    conditions: [{ type: 'text', field: 'payee', operator: 'contains', value: 'shell' }],
    categoryId: ids.Fuel,
  });
  await page.reload();
  await page.getByRole('button', { name: 'Apply rules' }).click();
  await expect(notice(page, 'Categorised 1 transaction')).toBeVisible();
});

test('reorders rules', async () => {
  await expect.poll(ruleNames).toEqual(['Coffee', 'Fuel']);
  await page.getByRole('button', { name: 'Move Fuel up' }).click();
  await expect.poll(ruleNames).toEqual(['Fuel', 'Coffee']);
});

test('turns a rule off, and edits it', async () => {
  await page.getByLabel('Coffee is on').click();
  await expect(page.getByLabel('Coffee is on')).not.toBeChecked();
  await page.getByRole('button', { name: 'Edit Coffee' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit rule' });
  await expect(dialog.getByLabel('Rule is on')).not.toBeChecked();
  await dialog.getByLabel('Name').fill('Coffee shops');
  await dialog.getByRole('button', { name: 'Save rule' }).click();
  await expect(dialog).toBeHidden();
  await expect(rule('Coffee shops')).toBeVisible();
});

test('deletes a rule, leaving what it categorised', async () => {
  await page.getByRole('button', { name: 'Delete Coffee shops' }).click();
  await page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  await expect(rule('Coffee shops')).toHaveCount(0);
  await page.goto(`/transactions?accountId=${current}`);
  await expect(page.getByTestId('transaction-Costa').first().getByLabel('Category for Costa')).toHaveValue('Eating out');
});
