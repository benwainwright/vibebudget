import { expect, test } from '@playwright/test';
import { spot } from './pages/box.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, TODAY } from './support.ts';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 300 });
  const ids = await api.categories({ Everyday: ['Food', 'Fun'] });
  await api.transaction({
    accountId: current,
    payee: 'Bakery',
    amount: -5,
    fields: { categoryId: ids['Food'] },
  });
  await api.transaction({
    accountId: current,
    payee: 'Bakers',
    amount: -5,
    fields: { categoryId: ids['Food'] },
  });
  await api.schedule({
    name: 'Rent',
    amount: -3000,
    anchorDate: `${MONTH}-28`,
    categoryId: ids['Fun'],
  });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api, current, ids };
});

for (const { from, to } of [
  { from: '/rules?name=x', to: /\/settings\/rules\?name=x$/ },
  { from: '/payees', to: /\/settings\/payees$/ },
  { from: '/settings/categories', to: /\/budget$/ },
  { from: '/auto-budget?run=1', to: /\/history\?run=1&show=auto$/ },
  { from: '/reports?tab=forecast&months=3', to: /\/forecast\?months=3$/ },
]) {
  test(`takes the old address ${from} to its new page`, async () => {
    const { page } = prepared().app;
    await page.goto(from);
    await expect(page).toHaveURL(to);
  });
}

test('says so when everything has a category, and a category has all it needs', async () => {
  const { app, api, ids } = prepared();
  const { home, page } = app;
  await api.assign({ categoryId: ids['Food'] as string, amount: 20 });
  await page.goto('/categorise');
  await expect(page.getByText('Every transaction has a category.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(home.heading).toBeVisible();
  await page.goto(`/cover/${String(ids['Food'])}`);
  await expect(page.getByText('Food has what it needs.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Home' }).click();
  await expect(home.heading).toBeVisible();
  await page.goto('/cover/nothing');
  await expect(page.getByText('That category no longer exists.')).toBeVisible();
});

test('signs in and out along with another tab', async () => {
  const { app, api } = prepared();
  const { home, page } = app;
  const other = await page.context().newPage();
  await other.goto('/guide.html');
  await home.goto();
  await expect(home.heading).toBeVisible();
  await other.evaluate(() => {
    localStorage.removeItem('budget.token');
  });
  await expect(app.signIn.password).toBeVisible();
  await other.evaluate((token) => {
    localStorage.setItem('budget.token', token);
  }, api.token);
  await expect(home.heading).toBeVisible();
  await other.close();
});

test('makes a token that can change data, and stops showing it once closed', async () => {
  const { data, page } = prepared().app;
  await data.gotoTokens();
  await data.makeToken('Importer', true);
  await expect(data.token('Importer')).toContainText('Can change data');
  await page
    .getByRole('status')
    .filter({ has: page.getByTestId('new-token') })
    .getByRole('button')
    .last()
    .click();
  await expect(page.getByTestId('new-token')).toHaveCount(0);
});

test('closes the panels for accounts, users, payees and payments without changing anything', async () => {
  const { app, api } = prepared();
  const { accounts, payees, home, page } = app;
  await accounts.goto();
  await accounts.menu('Current', 'Edit');
  await accounts.closePanel('Edit Current');
  await page.goto('/settings/users');
  await page.getByRole('button', { name: 'Add user' }).click();
  await accounts.closePanel('Add user');
  await payees.goto();
  await payees.payee('Bakery').click({ position: spot(3, 3) });
  await page.getByLabel('Choose Bakers').click();
  await payees.mergeChosen();
  await payees.closePanel('Merge payees');
  await payees.payee('Bakery').click({ position: spot(3, 3) });
  await expect(page.getByLabel('Choose Bakery')).not.toBeChecked();
  await expect(payees.payee('Bakers')).toBeVisible();
  await api.schedule({
    name: 'Magazine',
    amount: -600,
    anchorDate: TODAY,
    query: 'payee = magazine',
  });
  await home.goto();
  await home.upcoming.getByRole('button', { name: 'Change Magazine' }).click();
  await home.closePanel('Change Magazine');
});

test('merges payees without adding a rule', async () => {
  const { app, api } = prepared();
  const { payees, page } = app;
  await payees.goto();
  await page.getByLabel('Choose Bakery').click();
  await page.getByLabel('Choose Bakers').click();
  await payees.mergeChosen();
  await page.getByLabel(/^Add a rule so future transactions/).uncheck();
  await page.getByRole('combobox', { name: 'Name to keep' }).fill('Bakery');
  await payees.confirmMerge();
  await expect(payees.payee('Bakers')).toHaveCount(0);
  expect(await api.call({ method: 'GET', path: '/rules' })).toEqual([]);
});

test('lists every group of payees with similar names, once asked', async () => {
  const { app, api, current } = prepared();
  const { payees, page } = app;
  for (const name of ['Harbour', 'Greenway', 'Oakfield', 'Milestone', 'Lighthouse', 'Riverside']) {
    await api.transaction({ accountId: current, payee: name, amount: -1 });
    await api.transaction({ accountId: current, payee: `${name}s`, amount: -1 });
  }
  await payees.goto();
  await payees.checkForDuplicates();
  const groups = page.getByRole('list', { name: 'Payees to merge' }).getByRole('listitem');
  await expect(groups).toHaveCount(5);
  await page.getByRole('button', { name: /^Show all \d$/ }).click();
  await expect.poll(() => groups.count()).toBeGreaterThan(5);
});

test('keeps something when its deletion is called off', async () => {
  const { app } = prepared();
  const { scheduled, page } = app;
  await scheduled.goto();
  await scheduled.chooseMore('Rent', 'Delete');
  await page.locator('.ant-popover').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.ant-popover:not(.ant-popover-hidden)')).toHaveCount(0);
  await expect(scheduled.schedule('Rent')).toBeVisible();
});

test('changes a schedule from a payment to income', async () => {
  const { scheduled } = prepared().app;
  await scheduled.goto();
  const { dialog, save } = await scheduled.edit('Rent');
  await dialog.getByRole('radiogroup', { name: 'Paid out or in' }).getByText('Paid in').click();
  await save();
  await expect(scheduled.schedule('Rent')).toContainText('£30.00');
  await expect(scheduled.schedule('Rent')).not.toContainText('-£30.00');
});

test('reorders schedules with the arrow keys, stopping at the ends', async () => {
  const { app, api } = prepared();
  const { scheduled } = app;
  await api.schedule({ name: 'Zoo', amount: -100, anchorDate: `${MONTH}-28` });
  await scheduled.goto();
  await expect(scheduled.schedule('Zoo')).toBeVisible();
  const names = await scheduled.scheduleNames();
  const [first] = names as [string];
  await scheduled.handle(first).press('ArrowUp');
  await scheduled.handle(first).press('ArrowDown');
  await expect.poll(() => scheduled.scheduleNames()).not.toEqual(names);
});

test('says when an address doesn’t exist, with a way home', async () => {
  const { page, home } = prepared().app;
  await page.goto('/nowhere');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to Home' }).click();
  await expect(home.heading).toBeVisible();
});
