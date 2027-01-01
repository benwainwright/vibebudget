import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds, TODAY } from './support.ts';

const HOLIDAY = 'pot_mock_holiday';
const MONZO = 'Monzo Current Account ••1234';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 500 });
  const ids = await api.categories({ Everyday: ['Phone', 'Broadband', 'Drinks'] });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  await app.home.heading.waitFor();
  const syncNow = async () => {
    await app.accounts.goto();
    const synced = app.page.waitForResponse((response) => response.url().endsWith('/sync') && response.request().method() === 'POST');
    await app.accounts.sync(MONZO);
    const response = await synced;
    expect(response.ok()).toBe(true);
  };
  const searchFor = async (accountId: string, query: string) => {
    await app.transactions.goto(accountId);
    await app.transactions.search.fill(query);
    await app.transactions.search.press('Enter');
  };
  return { app, api, monzo, cash, ids, syncNow, searchFor };
});

test('keeps syncing when Monzo’s access wears out, by renewing it', async () => {
  const { app, api, monzo, syncNow } = prepared();
  for (const name of ['Bakery', 'Florist']) {
    await api.wearOutAccess();
    await api.bankSends({ amount: '-6.00', name });
    await syncNow();
    await app.transactions.goto(monzo);
    await expect(app.transactions.transaction(name)).toContainText('-£6.00');
  }
});

test('shows a bill paid from a pot leaving that pot once', async () => {
  const { app, api, syncNow } = prepared();
  await api.bankSends({ amount: '-20.00', name: 'Water', potId: HOLIDAY });
  await api.bankSends({ amount: '-30.00', name: 'Power', potId: HOLIDAY, listMove: true });
  await syncNow();
  await syncNow();
  await app.accounts.goto();
  await app.page
    .getByRole('link', { name: /^Holiday/ })
    .first()
    .click();
  await app.page.getByRole('button', { name: /transfers on/ }).click();
  await expect(app.page.getByRole('cell', { name: '-£20.00' })).toHaveCount(1);
  await expect(app.page.getByRole('cell', { name: '-£30.00' })).toHaveCount(1);
  await expect(app.page.getByRole('link', { name: 'Holiday £50.00' }).first()).toBeVisible();
});

test('makes interest paid into a pot ready to assign, once', async () => {
  const { app, api, syncNow } = prepared();
  await api.payFromPot({ potId: HOLIDAY, amount: '5.05', name: 'Interest', scheme: 'pot-savings' });
  await syncNow();
  await syncNow();
  await app.accounts.goto();
  await app.page
    .getByRole('link', { name: /^Holiday/ })
    .first()
    .click();
  await expect(app.transactions.transaction('Interest')).toHaveCount(1);
  await expect(app.transactions.transaction('Interest')).toContainText('£5.05');
  await expect(app.transactions.category('Interest')).toHaveText('Ready to Assign');
});

test('recognises the bank’s side of a transfer that was typed in', async () => {
  const { app, api, monzo, cash, syncNow, searchFor } = prepared();
  for (const date of [TODAY, daysFromToday(-1)]) {
    await api.transaction({ accountId: cash, payee: '', amount: -50, fields: { categoryId: 'transfer', transferAccountId: monzo, date } });
  }
  await api.bankSends({ amount: '50.00', name: 'Cash paid in' });
  await syncNow();
  await searchFor(monzo, 'amount = 50');
  await expect.poll(() => app.transactions.payees()).toEqual(['Transfer', 'Transfer']);
});

test('splits a scheduled payment as planned when it arrives', async () => {
  const { app, api, monzo, ids, syncNow, searchFor } = prepared();
  const [phone, broadband] = [ids['Phone'], ids['Broadband']];
  const { id } = await api.schedule({
    name: 'Telecom',
    amount: pounds(-40),
    anchorDate: TODAY,
    categoryId: phone,
    query: 'payee = Telecom',
  });
  const splits = [
    { categoryId: phone, amount: pounds(-15) },
    { categoryId: broadband, amount: pounds(-25) },
  ];
  await api.call({ method: 'PUT', path: `/recurring/${id}/changes/${TODAY}`, data: { date: TODAY, amount: pounds(-40), splits } });
  for (const date of [daysFromToday(-1), TODAY]) {
    await api.bankSends({ amount: '-42.00', name: 'Telecom', date });
    await syncNow();
  }
  await searchFor(monzo, 'payee = Telecom and category = Broadband');
  await expect.poll(() => app.transactions.payees()).toEqual(['Telecom']);
  await app.transactions.menu('Telecom', 'Split across categories');
  const form = app.page.getByRole('form', { name: 'Split' });
  await expect(form.getByLabel('Amount 1')).toHaveValue('17.00');
  await expect(form.getByLabel('Amount 2')).toHaveValue('25.00');
});

test('splits an overdue payment as planned when it is matched by hand', async () => {
  const { app, api, cash, ids, searchFor } = prepared();
  const due = daysFromToday(-2);
  const { id } = await api.schedule({ name: 'Insurance', amount: pounds(-40), anchorDate: due, categoryId: ids['Phone'] });
  const splits = [ids['Phone'], ids['Broadband']].map((categoryId) => ({ categoryId, amount: pounds(-20) }));
  await api.call({ method: 'PUT', path: `/recurring/${id}/changes/${due}`, data: { date: due, amount: pounds(-40), splits } });
  await api.transaction({ accountId: cash, payee: 'Insurer', amount: -40, fields: { date: due } });
  await app.home.goto();
  await app.home.openOverdue('Insurance');
  await app.home.matchOverdue('Insurance', 'Insurer');
  await expect(app.home.upcoming.getByRole('button', { name: 'Match or dismiss Insurance' })).toHaveCount(0);
  await searchFor(cash, 'payee = Insurer and category = Broadband');
  await expect(app.transactions.transaction('Insurer')).toBeVisible();
});

test('pairs the closest of two entries typed in with the bank’s payment', async () => {
  const { app, api, monzo, ids, syncNow } = prepared();
  const typed = { accountId: monzo, amount: pounds(-10), payee: 'Corner shop', categoryId: ids['Drinks'], splits: [] };
  for (const date of [TODAY, daysFromToday(-2)]) {
    await api.call({ method: 'POST', path: '/transactions/by-hand', data: { ...typed, date } });
  }
  await app.home.goto();
  await expect(app.home.waitingFor('Corner shop')).toHaveCount(2);
  await api.bankSends({ amount: '-10.00', name: 'Corner shop' });
  await syncNow();
  await app.home.goto();
  await expect(app.home.waitingFor('Corner shop')).toHaveCount(1);
});

test('pairs an entry with the closest of two payments already in from the bank', async () => {
  const { app, api, syncNow } = prepared();
  for (const day of [0, -1]) {
    await api.bankSends({ amount: '-12.00', name: 'Greengrocer', date: daysFromToday(day) });
  }
  await syncNow();
  await app.home.goto();
  await app.page.getByRole('button', { name: 'Add transaction' }).click();
  await app.newTransaction.fill({ amount: '12', payee: 'Greengrocer', category: 'Drinks' });
  await app.newTransaction.submit();
  await expect(app.page.getByText(/^Added/).first()).toBeVisible();
  await app.home.goto();
  await expect(app.home.recent).toBeVisible();
  await expect(app.home.waitingFor('Greengrocer')).toHaveCount(0);
});

test('offers other pending payments to pair by hand, closest first', async () => {
  const { app, api, monzo, ids, syncNow } = prepared();
  await api.bankSendsPending('-80.00', 'Opera');
  await api.bankSendsPending('-55.00', 'Theatre');
  await syncNow();
  await api.call({
    method: 'POST',
    path: '/transactions/by-hand',
    data: { accountId: monzo, date: TODAY, amount: pounds(-60), payee: 'Night out', categoryId: ids['Drinks'], splits: [] },
  });
  await app.home.goto();
  await app.home.openWaiting('Night out');
  const options = app.page.getByTestId(/^option-/);
  await expect(options.first()).toContainText('Theatre');
  await app.home.pairWith('Theatre');
  await app.transactions.goto(monzo);
  await expect(app.transactions.pending('Night out')).toContainText('-£55.00');
});

test('categorises what is still pending once a new rule matches it', async () => {
  const { app, api, monzo, syncNow } = prepared();
  await api.bankSendsPending('-4.00', 'Tea room');
  await syncNow();
  await app.rules.goto();
  const form = await app.rules.add();
  await form.name.fill('Tea');
  await form.statement.fill('set category = Drinks where payee ~ tea');
  await form.saveAndApply();
  await expect(form.dialog).toBeHidden();
  await app.transactions.goto(monzo);
  await expect(app.transactions.category('Tea room')).toHaveText('Drinks');
});

test('leaves the bank’s transactions, with their amounts and dates, as the bank has them', async () => {
  const { app, monzo } = prepared();
  const { page, transactions } = app;
  await transactions.goto(monzo);
  await transactions.menu('Grocer & Co', 'Edit');
  const form = page.getByRole('form', { name: 'Edit transaction' });
  await expect(form.getByLabel('Amount')).toBeDisabled();
  await expect(form.getByLabel('Date')).toBeDisabled();
  await expect(form.getByText('which sets the amount and date')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await form.getByLabel('Payee').fill('Corner grocer');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(transactions.transaction('Corner grocer')).toBeVisible();
  await transactions.choose('Corner grocer');
  await expect(transactions.chosen.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(transactions.chosen.getByRole('button', { name: 'Delete' })).toHaveCount(0);
});

test('starts an account afresh from an export when its starting balance was deleted', async () => {
  const { app, api, monzo, searchFor } = prepared();
  const csv = [
    'Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description',
    'tx_old_one,24/10/2026,12:00:00,Card payment,Uber,,,-12.20,GBP,-12.20,GBP,,,,',
  ].join('\n');
  await app.accounts.goto();
  await app.accounts.unlink(MONZO);
  await expect(app.accounts.account(MONZO)).toContainText('Not linked');
  await searchFor(monzo, 'payee = "Starting balance"');
  await app.transactions.delete('Starting balance');
  await expect(app.transactions.transaction('Starting balance')).toHaveCount(0);
  await api.linkMonzo();
  await app.reload();
  await app.accounts.goto();
  await app.accounts.menu(MONZO, 'Fill gaps from a Monzo export');
  const dialog = app.page.getByRole('dialog', { name: 'Fill gaps from a Monzo export' });
  await dialog
    .getByLabel('Monzo export', { exact: true })
    .setInputFiles({ name: 'monzo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(dialog.getByTestId('statement-result')).toContainText('Added 1 transaction');
  await searchFor(monzo, 'payee = "Starting balance"');
  await expect(app.transactions.transaction('Starting balance')).toBeVisible();
});

test('stops counting a pot’s money as spent once the category it was spent on is deleted', async () => {
  const { app, api, ids } = prepared();
  const accounts = await api.call<{ id: string; name: string }[]>({ method: 'GET', path: '/accounts' });
  const later = String(accounts.find((account) => account.name === 'Later')?.id);
  await api.call({ method: 'PUT', path: `/accounts/${later}/spent-on`, data: { categoryId: ids['Broadband'] } });
  await app.budget.goto();
  await app.budget.delete({ name: 'Broadband', warning: 'Delete Broadband?' });
  const panel = await app.budget.edit('Phone');
  await app.budget.settled();
  await panel.getByLabel('Pot for Phone', { exact: true }).click();
  await expect(app.budget.option('Later')).toBeVisible();
});
