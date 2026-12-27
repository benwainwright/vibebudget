import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds, TODAY } from './support.ts';

const ALL_POTS = /\/api\/pots(\?|$)/;
const HOLIDAY = 'pot_mock_holiday';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const [monzo] = (await api.linkMonzo()) as [string];
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 100 });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun', 'Gifts'] });
  const app = await signedIn({ browser, api });
  return { app, api, monzo, cash, ids };
});

test('chooses which Monzo account the pots belong to, and says when it has none', async () => {
  const { app } = prepared();
  const { potSettings, page } = app;
  await page.route(ALL_POTS, async (route) => {
    const response = await route.fetch();
    const body = (await response.json()) as {
      accounts: { id: string; name: string }[];
      settings: { accountId: string };
    };
    const accounts = [...body.accounts, { id: 'joint', name: 'Joint account' }];
    await route.fulfill({ response, json: { ...body, accounts, pots: [] } });
  });
  const asked = page.waitForRequest(
    (request) => request.url().endsWith('/pots/settings') && request.method() === 'PATCH',
  );
  await page.route('**/api/pots/settings', (route) => route.fulfill({ json: {} }));
  await potSettings.goto();
  await expect(potSettings.pots).toContainText(/Monzo didn’t return any pots for Monzo/);
  await potSettings.pick({ within: potSettings.pots, label: 'Account', name: 'Joint account' });
  const request = await asked;
  expect(request.postDataJSON()).toEqual({ accountId: 'joint' });
  await page.unrouteAll({ behavior: 'wait' });
});

test('says that a page couldn’t be shown, and shows it once reloaded', async () => {
  const { app } = prepared();
  const { page, rules } = app;
  await page.route('**/api/rules*', (route) => route.fulfill({ json: { nothing: true } }));
  await rules.goto();
  await expect(page.getByText('This page couldn’t be shown')).toBeVisible();
  await page.unroute('**/api/rules*');
  await page.getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('heading', { name: 'Rules' }).first()).toBeVisible();
  await expect(page.getByText('This page couldn’t be shown')).toHaveCount(0);
});

test('says that a panel couldn’t be shown, leaving the page behind it', async () => {
  const { app } = prepared();
  const { page } = app;
  await page.route('**/api/categories*', (route) =>
    route.fulfill({ json: { categories: 5, groups: 5 } }),
  );
  await page.goto('/add');
  await expect(page.getByRole('dialog', { name: 'Something went wrong' })).toContainText(
    'This couldn’t be shown',
  );
  await page.unroute('**/api/categories*');
  await page.getByRole('dialog').getByRole('button', { name: 'Reload' }).click();
  await expect(page.getByRole('dialog', { name: 'Add transaction' })).toBeVisible();
});

test('categorises a payment from an earlier month', async () => {
  const { app, api, cash } = prepared();
  const { home, categorise } = app;
  await api.transaction({
    accountId: cash,
    payee: 'Old lunch',
    amount: -8,
    fields: { date: daysFromToday(-40) },
  });
  await home.goto();
  await home.categorise('Old lunch');
  await expect(categorise.panel('Old lunch')).toBeVisible();
  await categorise.choice('Fun').click();
  await expect(categorise.panel('Old lunch')).toHaveCount(0);
});

test('finds a payee by its tag', async () => {
  const { app, api, cash } = prepared();
  const { payees } = app;
  await api.transaction({ accountId: cash, payee: 'Corner shop', amount: -3 });
  await api.transaction({ accountId: cash, payee: 'Bus company', amount: -2 });
  await api.payeeTags('Bus company', ['travel']);
  await payees.goto();
  await expect(payees.payee('Corner shop')).toBeVisible();
  await payees.search('trav');
  await expect(payees.payee('Corner shop')).toHaveCount(0);
  await expect(payees.payee('Bus company')).toBeVisible();
});

test('takes one of three parts off a split typed in by hand', async () => {
  const { app } = prepared();
  const { home, newTransaction, page } = app;
  await home.goto();
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await newTransaction.fill({ amount: '30', payee: 'Department store', category: 'Gifts' });
  await newTransaction.split();
  await page.getByRole('button', { name: 'Add part' }).click();
  await newTransaction.partPayee(3).fill('Cafe');
  await page.getByRole('button', { name: 'Delete part 2' }).click();
  await expect(newTransaction.partPayee(2)).toHaveValue('Cafe');
  await expect(newTransaction.partPayee(3)).toHaveCount(0);
});

test('pairs by hand with a bank transaction for the same amount', async () => {
  const { app, api, monzo, ids } = prepared();
  const { home } = app;
  await api.call({
    method: 'POST',
    path: '/transactions/by-hand',
    data: {
      accountId: monzo,
      payee: 'Florist',
      amount: pounds(-18),
      date: daysFromToday(-12),
      categoryId: ids['Gifts'],
      splits: [],
    },
  });
  await api.bankSends({ amount: '-18.00', name: 'SQ *PETALS' });
  await api.sync(monzo);
  await home.goto();
  await home.openWaiting('Florist');
  await home.pairWith('SQ *PETALS');
  await expect(app.page.getByText('Paired with the bank’s transaction')).toBeVisible();
  await expect(home.waitingFor('Florist')).toHaveCount(0);
});

test('names the other account when a transfer is edited, and explains a payee’s usual category', async () => {
  const { app, api, monzo, cash, ids } = prepared();
  const { transactions, page } = app;
  await api.transaction({
    accountId: cash,
    payee: 'Moved',
    amount: -20,
    fields: { transferAccountId: monzo },
  });
  await transactions.goto(cash);
  await transactions.menu('Transfer', 'Edit');
  await expect(transactions.dialog('Edit Transfer')).toContainText('Monzo');
  await page.keyboard.press('Escape');

  await api.transaction({
    accountId: monzo,
    payee: 'Bakehouse',
    amount: -4,
    fields: { categoryId: ids['Groceries'], date: daysFromToday(-1) },
  });
  await api.bankSends({ amount: '-6.00', name: 'Bakehouse' });
  await api.sync(monzo);
  await transactions.goto(monzo);
  await transactions.search.fill('amount = 6');
  await transactions.search.press('Enter');
  await expect.poll(() => transactions.payees()).toEqual(['Bakehouse']);
  await expect(await transactions.whyCategory('Bakehouse')).toContainText(
    'the category last used for “Bakehouse”',
  );
  await page.keyboard.press('Escape');

  await api.call({
    method: 'POST',
    path: '/rules',
    data: { name: 'Tidy tailor', query: 'payee = "SQ *TAILOR 77"', payee: 'Tailor' },
  });
  await api.bankSends({ amount: '-9.00', name: 'SQ *TAILOR 77' });
  await api.sync(monzo);
  await transactions.goto(monzo);
  await transactions.search.fill('amount = 9');
  await transactions.search.press('Enter');
  await expect.poll(() => transactions.payees()).toEqual(['Tailor']);
  await expect(await transactions.whyCategory('Tailor')).toContainText(
    'From “SQ *TAILOR 77” by “Tidy tailor”',
  );
});

test('closes a suggested schedule without adding it', async () => {
  const { app, api, cash } = prepared();
  const { scheduled } = app;
  for (const days of [-91, -61, -30]) {
    await api.transaction({
      accountId: cash,
      payee: 'Phone company',
      amount: -12,
      fields: { date: daysFromToday(days) },
    });
  }
  await scheduled.goto();
  await scheduled.scheduleFound('Phone company');
  await scheduled.closePanel('Add scheduled payment');
  await expect(scheduled.schedule('Phone company')).toHaveCount(0);
});

test('doesn’t offer a pot whose money counts as spent as a category’s pot', async () => {
  const { app, api, ids } = prepared();
  const { budget, page } = app;
  const accounts = await api.call<{ id: string; name: string }[]>({
    method: 'GET',
    path: '/accounts',
  });
  const later = String(accounts.find((account) => account.name === 'Later')?.id);
  await api.call({
    method: 'PUT',
    path: `/accounts/${later}/spent-on`,
    data: { categoryId: ids['Gifts'] },
  });
  await budget.goto();
  const panel = await budget.edit('Fun');
  await budget.settled();
  await panel.getByLabel('Pot for Fun', { exact: true }).click();
  await expect(budget.option('Holiday')).toBeVisible();
  await expect(budget.option('Later')).toHaveCount(0);
  await page.keyboard.press('Escape');
});

test('auto budgets from the app: moves money between pots, then says what it did', async () => {
  const { app, api, ids } = prepared();
  const { budget, autoBudget, page } = app;
  await api.call({
    method: 'PATCH',
    path: `/categories/${String(ids['Fun'])}`,
    data: { potId: HOLIDAY },
  });
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { enabled: true } });
  await api.target({ categoryId: ids['Fun'] as string, amount: 40 });
  await budget.goto();
  await budget.autoBudget();
  await expect(page.getByText(/^Auto budget assigned £/)).toBeVisible();
  await api.target({ categoryId: ids['Fun'] as string, amount: 60 });
  await app.reload();
  await budget.autoBudget();
  await expect(page.getByText(/^Auto budget assigned £/)).toBeVisible();
  await autoBudget.goto();
  await expect(page.getByRole('region', { name: 'Pots' }).first()).toContainText(
    'Then it moved money between pots',
  );
});

test('takes money back from every category that refunds left with too much', async () => {
  const { app, api, monzo, ids } = prepared();
  const { accounts, autoBudget, page } = app;
  const refunded = { ['Shoe shop']: ids['Gifts'], ['Toy shop']: ids['Groceries'] };
  for (const [payee, categoryId] of Object.entries(refunded)) {
    await api.transaction({
      accountId: monzo,
      payee,
      amount: -5,
      fields: { categoryId, date: daysFromToday(-1) },
    });
    await api.bankSends({ amount: '9.00', name: payee });
  }
  await api.call({ method: 'POST', path: '/budget/auto' });
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { autoBudgetOnIncome: true } });
  await accounts.goto();
  await accounts.sync('Monzo Current Account ••1234');
  await autoBudget.goto();
  await expect(autoBudget.runs.first()).toContainText(
    '2 categories became overfunded, by £18.00 in all, when you synced',
  );
  await expect(page.getByText(/^Had £9\.00, with no target/).first()).toBeVisible();
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { autoBudgetOnIncome: false } });
});

test('brings in payments made from pots before working out what to move', async () => {
  const { app, api, monzo } = prepared();
  const { budget, page, transactions } = app;
  await budget.goto();
  await api.payFromPot({ potId: HOLIDAY, amount: '-4.00', name: 'Noodle Bar' });
  const checked = page.waitForResponse((response) => response.url().includes('/pots/payments'), {
    timeout: 25_000,
  });
  await budget.assign('Groceries', '11');
  const response = await checked;
  expect(await response.json()).toEqual({ imported: 1 });
  await page.goto(`/pots/${monzo}/${HOLIDAY}`);
  await expect(transactions.transaction('Noodle Bar')).toBeVisible();
});

test('catches up once, after two changes that overlap', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  await budget.goto();
  await page.route('**/api/budget/*/categories/*', async (route) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 700);
    });
    await route.continue();
  });
  const saved = ['21', '22'].map((amount) =>
    page.waitForResponse(
      (response) =>
        response.request().postData() === JSON.stringify({ amount: pounds(Number(amount)) }),
    ),
  );
  await budget.assign('Groceries', '21');
  await budget.assign('Gifts', '22');
  await Promise.all(saved);
  await page.unroute('**/api/budget/*/categories/*');
  await app.reload();
  await expect(budget.assigned('Groceries')).toHaveValue('21.00');
  await expect(budget.assigned('Gifts')).toHaveValue('22.00');
});

test('lists each payment when one is split just this once', async () => {
  const { app, api, ids } = prepared();
  const { page } = app;
  const { id } = await api.schedule({
    name: 'Club',
    amount: pounds(-10),
    anchorDate: TODAY,
    categoryId: ids['Fun'],
    query: 'payee = club',
  });
  await api.call({
    method: 'PUT',
    path: `/recurring/${id}/changes/${TODAY}`,
    data: {
      date: TODAY,
      amount: pounds(-12),
      splits: [
        { categoryId: ids['Fun'], amount: pounds(-7) },
        { categoryId: ids['Gifts'], amount: pounds(-5) },
      ],
    },
  });
  await page.goto('/scheduled/coming-up');
  await expect(
    page
      .getByText(/^Just this once, usually £10\.00/)
      .or(page.getByText(/Just this once.*Gifts/))
      .first(),
  ).toBeVisible();
});
