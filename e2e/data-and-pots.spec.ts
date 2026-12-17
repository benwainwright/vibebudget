import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { Api, navigate, notice, signedIn } from './support.ts';

// Exporting everything and importing it again, Monzo pots in the sidebar,
// and searching payees.
test.describe.configure({ mode: 'serial' });

let page: Page;
let api: Api;
let current: string;
let exported: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 100)).id;
  const ids = await api.categories({ Everyday: ['Groceries'] });
  await api.transaction(current, 'Bakery', -4, { categoryId: ids.Groceries, note: 'Birthday cake', tags: ['party'] });
  page = await signedIn(browser, api);
  await page.goto('/data');
});

test.afterAll(async () => {
  await page.context().close();
  await api.dispose();
});

test('exports everything to a file', async () => {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export everything' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^budget-\d{4}-\d{2}-\d{2}\.json$/);
  exported = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(exported);
  await expect(notice(page, 'Exported 2 transactions')).toBeVisible();
  const data = JSON.parse(await readFile(exported, 'utf8'));
  expect(data.format).toBe('budget-export');
});

test('imports a file, replacing everything that was there', async () => {
  await api.transaction(current, 'After the export', -1);
  await page.getByLabel('Export file').setInputFiles(exported);
  await page.getByRole('button', { name: 'Import' }).click();
  const confirm = page.getByRole('dialog', { name: 'Replace everything here?' });
  await expect(confirm).toContainText('replaced by budget-');
  await confirm.getByRole('button', { name: 'Replace everything' }).click();
  await expect(notice(page, 'Imported 2 transactions in 1 accounts')).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Transactions' }).click();
  await expect(page.getByTestId('transaction-After the export')).toHaveCount(0);
  const bakery = page.getByTestId('transaction-Bakery');
  await expect(bakery.getByTestId('note')).toHaveText('Birthday cake');
  await expect(bakery.getByRole('button', { name: 'Show transactions tagged party' })).toBeVisible();
});

test('searches payees', async () => {
  await navigate(page, 'Payees');
  await expect(page.getByTestId('payee-Bakery')).toBeVisible();
  await page.getByLabel('Search payees').fill('bak');
  await expect(page.getByTestId('payee-Bakery')).toBeVisible();
  await expect(page.getByTestId('payee-Starting balance')).toHaveCount(0);
  await page.getByLabel('Search payees').fill('nothing like it');
  await expect(page.getByText('No payees match.')).toBeVisible();
});

test('shows Monzo pots in the sidebar, each with its own page', async () => {
  await api.linkBank('monzo');
  await page.reload();
  const pots = page.getByTestId('pots-nav');
  await expect(pots.getByRole('link', { name: /^Holiday/ })).toContainText('£100.00');
  await pots.getByRole('link', { name: /^Holiday/ }).click();
  await expect(page.getByRole('heading', { name: 'Holiday' })).toBeVisible();
  await expect(page.getByTestId('pot-balance')).toHaveText('£100.00');
  await expect(page.getByText('No part of the budget is kept in this pot.')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Money moved in and out' })).toContainText('£100.00');
});

test('hides a pot from the sidebar', async () => {
  await page.getByRole('button', { name: 'Choose which pots show' }).click();
  await page.getByRole('menuitem', { name: 'Later' }).click();
  await page.keyboard.press('Escape');
  const pots = page.getByTestId('pots-nav');
  await expect(pots.getByRole('link', { name: /^Later/ })).toHaveCount(0);
  await expect(pots.getByRole('link', { name: /^Bills/ })).toBeVisible();
  await page.reload();
  await expect(pots.getByRole('link', { name: /^Holiday/ })).toBeVisible();
  await expect(pots.getByRole('link', { name: /^Later/ })).toHaveCount(0);
});
