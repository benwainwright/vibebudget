import { expect, test, type Locator } from '@playwright/test';
import { MOCK_BANK_URL } from './environment.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, TODAY } from './support.ts';

const HOLIDAY = 'pot_mock_holiday';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Food', 'Fun'] });
  const [monzo] = (await api.linkMonzo()) as [string];
  const app = await signedIn({ browser, api });
  return { app, api, monzo, ids };
});

const settings = async () => {
  const { api } = prepared();
  const { settings: saved } = await api.call<{ settings: Record<string, unknown> }>({
    method: 'GET',
    path: '/pots',
  });
  return saved;
};

const fillAndLeave = async (field: Locator, value: string) => {
  await field.fill(value);
  await field.blur();
};

test('chooses the pot for later months, when to move it, and what to keep outside', async () => {
  const { potSettings } = prepared().app;
  await potSettings.goto();
  await potSettings.pick({
    within: potSettings.pots,
    label: 'Pot for later months',
    name: 'Later',
  });
  await expect.poll(settings).toHaveProperty('laterPotId', expect.stringContaining('pot_'));
  await fillAndLeave(potSettings.pots.getByLabel(/^Move next month’s money/), '3');
  await expect.poll(settings).toHaveProperty('rolloverDays', 3);
  await fillAndLeave(potSettings.pots.getByLabel('Always keep this much outside the pots'), '25');
  await expect.poll(settings).toHaveProperty('keepInAccount', 2500);
});

test('warns about a chosen pot that has gone from Monzo', async () => {
  const { app, api, ids } = prepared();
  await api.call({
    method: 'PATCH',
    path: `/categories/${String(ids['Fun'])}`,
    data: { potId: 'pot_gone' },
  });
  await app.potSettings.goto();
  await expect(
    app.page.getByText('A pot that is chosen here no longer exist in Monzo. Choose another.'),
  ).toBeVisible();
  await api.call({
    method: 'PATCH',
    path: `/categories/${String(ids['Fun'])}`,
    data: { potId: null },
  });
});

test('says which move Monzo refused, and moves the money once it can', async () => {
  const { app, api, ids } = prepared();
  const { potSettings, page } = app;
  await api.assign({ categoryId: ids['Food'] as string, amount: 20 });
  await api.call({
    method: 'PATCH',
    path: `/categories/${String(ids['Food'])}`,
    data: { potId: HOLIDAY },
  });
  await api.call({
    method: 'PATCH',
    path: '/pots/settings',
    data: { enabled: true, laterPotId: null, keepInAccount: 0 },
  });
  await api.request.post(`${MOCK_BANK_URL}/monzo/mock/pots/${HOLIDAY}/minimum`, {
    data: { minimum: '90.00' },
  });
  await potSettings.goto();
  const syncNow = page.getByRole('button', { name: 'Sync pots now' });
  await syncNow.click();
  await expect(potSettings.notice(/^Couldn’t move money for Holiday: /)).toBeVisible();
  await api.request.post(`${MOCK_BANK_URL}/monzo/mock/pots/${HOLIDAY}/minimum`, {
    data: { minimum: '0' },
  });
  await potSettings.setPotMinimum('Holiday', '0');
  await expect.poll(settings).toHaveProperty(`potMinimums.${HOLIDAY}`, 0);
  await syncNow.click();
  await expect(potSettings.notice(/^Moved money between 1 pot/)).toBeVisible();
  await page.goto('/history?show=pots');
  await expect(page.getByText(/^Moved £80\.00 out of the Holiday pot$/)).toBeVisible();
  await expect(page.getByText(/^Couldn’t move £80\.00 out of the Holiday pot$/)).toBeVisible();
});

test('moves nothing between pots until no category is overspent', async () => {
  const { app, api, monzo, ids } = prepared();
  const { budget, potSettings, page } = app;
  await api.assign({ categoryId: ids['Food'] as string, amount: 25 });
  await api.transaction({
    accountId: monzo,
    payee: 'Cinema',
    amount: -5,
    fields: { categoryId: ids['Fun'] },
  });
  await potSettings.goto();
  await expect(potSettings.potPlan).toContainText('Waiting to move money: Fun is overspent.');
  const syncNow = page.getByRole('button', { name: 'Sync pots now' });
  await syncNow.click();
  await expect(
    potSettings.notice(
      'Pot moves are waiting: Fun is overspent. They carry on once that’s covered.',
    ),
  ).toBeVisible();

  await budget.goto();
  await budget.assign('Fun', '5');
  await expect(page.getByText('Moving money between pots in 15 seconds')).toBeVisible({
    timeout: 25_000,
  });
  await page.locator('.ant-notification').getByRole('button', { name: 'Move now' }).click();
  await expect(potSettings.notice(/^Moved money between 1 pot/)).toBeVisible();
});

test('leaves the pots as they are when a move is called off', async () => {
  const { app, api, ids } = prepared();
  const { budget, page } = app;
  await api.call({
    method: 'PATCH',
    path: `/categories/${String(ids['Food'])}`,
    data: { potId: HOLIDAY },
  });
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { enabled: true } });
  await budget.goto();
  await budget.assign('Food', '31');
  await expect(page.getByText('Moving money between pots in 15 seconds')).toBeVisible({
    timeout: 25_000,
  });
  await page.locator('.ant-notification').getByRole('button', { name: 'Don’t move' }).click();
  await expect(page.getByText(/^Pots left as they are\./)).toBeVisible();
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { enabled: false } });
});

test('shows a hidden pot again', async () => {
  const { shell, home } = prepared().app;
  await home.goto();
  await shell.togglePot('Later');
  await expect(shell.pot('Later')).toBeHidden();
  await shell.showHidden('pots');
  await expect(shell.pot('Later')).toBeVisible();
  await shell.togglePot('Later');
  await expect(shell.pot('Later')).toBeVisible();
});

test('changes a pending payment’s category from the home page', async () => {
  const { home, page } = prepared().app;
  await home.goto();
  await home.recentOne('Coffee Cart').getByRole('button', { name: 'Edit Coffee Cart' }).click();
  await home.closePanel('Edit Coffee Cart');
  await home.recentOne('Coffee Cart').getByRole('button', { name: 'Edit Coffee Cart' }).click();
  const form = page.getByRole('form', { name: 'Edit pending payment' });
  await home.pick({ within: form, label: 'Category', name: 'Fun' });
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await expect(home.recentOne('Coffee Cart')).toContainText('Fun');
});

test('shows only a pending payment’s payee when its row is pressed', async () => {
  const { app, monzo } = prepared();
  const { transactions } = app;
  await transactions.goto(monzo);
  await transactions.pending('Coffee Cart').getByRole('cell', { name: /^-£/ }).first().click();
  await expect(transactions.search).toHaveValue(/Coffee Cart/);
});

test('fills gaps from an export without the earlier pot moves', async () => {
  const { app } = prepared();
  const { accounts } = app;
  await accounts.goto();
  const testId = await accounts.accountsNamedLike('Monzo').first().getAttribute('data-testid');
  const name = String(testId).slice('account-'.length);
  await accounts.menu(name, 'Fill gaps from a Monzo export');
  await accounts.closePanel(`Fill gaps in ${name}`);
  await accounts.menu(name, 'Fill gaps from a Monzo export');
  const dialog = accounts.dialog(`Fill gaps in ${name}`);
  await dialog.getByLabel('Add earlier moves to and from pots too').click();
  const csv = [
    'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description',
    'tx_gap,24/10/2026,12:00:00,Card payment,Uber,,,-12.20,GBP,-12.20,GBP,,,,',
  ].join('\n');
  await dialog
    .getByLabel('Monzo export')
    .setInputFiles({ name: 'monzo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(dialog.getByTestId('statement-result')).toContainText('Added 1 transaction');
});

test('says when auto budget is running, then what set it off, until dismissed', async () => {
  const { app, api, ids } = prepared();
  const { autoBudget, home, page } = app;
  await api.target({
    categoryId: ids['Fun'] as string,
    amount: 5,
    extra: { unit: 'week', due: TODAY },
  });
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { autoBudgetOnIncome: true } });
  await api.schedule({
    name: 'Wages',
    amount: 10_000,
    anchorDate: TODAY,
    categoryId: 'income',
    query: 'payee ~ wages',
  });
  await api.bankSends({ amount: '100.00', name: 'Wages one' });
  await api.bankSends({ amount: '120.00', name: 'Wages two' });
  await api.schedulerCalls('sync');
  await home.goto();
  await expect(autoBudget.ranNotice).toContainText('2 payments came in, £220.00 in all');
  await page.route('**/api/budget/auto/runs*', async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as { runs: Record<string, unknown>[]; unseen: number };
    await route.fulfill({
      response,
      json: {
        ...body,
        runs: body.runs.map((run, index) => (index === 0 ? { ...run, status: 'running' } : run)),
      },
    });
  });
  await app.reload();
  await expect(page.getByText('Auto budget is running')).toBeVisible();
  await page.unroute('**/api/budget/auto/runs*');
  await app.reload();
  await expect(autoBudget.ranNotice).toContainText('payments came in');
  await autoBudget.dismissNotice();
  await expect(autoBudget.ranNotice).toHaveCount(0);
});
