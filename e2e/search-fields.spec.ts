import { expect, test } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH, pounds, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const LONG_AGO = daysFromToday(-400);

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: accountId } = await api.account({ name: 'Current' });
  const { id: savings } = await api.account({ name: 'Savings' });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.transaction({
    accountId,
    payee: 'Bakery',
    amount: -4,
    fields: { categoryId: ids['Groceries'], memo: 'Sourdough loaf', note: 'Birthday cake', tags: ['treat'] },
  });
  await api.transaction({ accountId, payee: 'Cinema', amount: -12, fields: { date: daysFromToday(-1), categoryId: ids['Fun'] } });
  await api.transaction({ accountId, payee: 'Old shop', amount: -30, fields: { date: LONG_AGO } });
  await api.transaction({ accountId: savings, payee: 'Interest', amount: 2 });
  await api.transaction({ accountId, payee: '', amount: -7, fields: { categoryId: 'transfer', transferAccountId: savings } });
  const { id: market } = await api.transaction({ accountId, payee: 'Market', amount: -10 });
  await api.call({
    method: 'PUT',
    path: `/transactions/${market}/splits`,
    data: {
      splits: [
        { categoryId: ids['Groceries'], amount: pounds(-6), payee: 'Fishmonger', transferAccountId: null },
        { categoryId: ids['Fun'], amount: pounds(-4), payee: '', transferAccountId: null },
      ],
    },
  });
  await api.payeeTags('Cinema', ['outings']);
  await api.schedule({ name: 'Films', amount: pounds(-12), anchorDate: daysFromToday(-1), query: 'payee = cinema' });
  const [monzo] = (await api.linkMonzo()) as [string];
  await api.bankSendsPending('-3.50', 'Kiosk');
  await api.sync(monzo);
  const app = await signedIn({ browser, api });
  await app.transactions.goto('all');
  return { app, api };
});

const OURS = new Set(['Bakery', 'Cinema', 'Old shop', 'Interest', 'Market', 'Transfer']);

const SEARCHES: [query: string, found: string[]][] = [
  ['bak', ['Bakery']],
  ['"bak"', ['Bakery']],
  ['payee ^ bak', ['Bakery']],
  ['payee = fishmonger', ['Market']],
  ['payee ~~ bakry', ['Bakery']],
  ['payee in [Bakery, Cinema]', ['Bakery', 'Cinema']],
  ['memo ~ sourdough', ['Bakery']],
  ['note ~ cake', ['Bakery']],
  ['note is not empty', ['Bakery']],
  ['note is empty and category = Fun', ['Cinema', 'Market']],
  ['tag is empty and category = Groceries', ['Market']],
  ['text ~ loaf', ['Bakery']],
  ['tag = treat', ['Bakery']],
  ['payee.tag = outings', ['Cinema']],
  ['account = Savings', ['Interest', 'Transfer']],
  ['schedule = Films', ['Cinema']],
  ['schedule != none', ['Cinema']],
  ['category = Fun', ['Cinema', 'Market']],
  ['split = yes', ['Market']],
  ['split = no and category = Fun', ['Cinema']],
  ['settled = yes and payee = bakery', ['Bakery']],
  ['settled = no', []],
  ['transfer = yes', ['Transfer']],
  ['transfer = no and account = Savings', ['Interest']],
  ['direction = in and account = Savings', ['Interest', 'Transfer']],
  ['amount > 29 and payee ~ shop', ['Old shop']],
  ['amount != 4 and category = Groceries', ['Market']],
  [`date = ${TODAY} and category = Groceries`, ['Bakery', 'Market']],
  [`date > ${LONG_AGO} and payee ~ shop`, []],
  [`date < today and category = Fun`, ['Cinema']],
  ['date = yesterday and category = Fun', ['Cinema']],
  ['date != today and category = Fun', ['Cinema']],
  ['date = 1 day ago and category = Fun', ['Cinema']],
  ['date > last 2 years and payee = market', ['Market']],
  ['date >= this week and payee = bakery', ['Bakery']],
  ['date <= last year and payee ~ shop', ['Old shop']],
  ['date < next 2 months and payee = bakery', ['Bakery']],
  ['month != this month and payee ~ shop', ['Old shop']],
  [`month = ${MONTH} and payee = bakery`, ['Bakery']],
  [`day = ${String(Number(TODAY.slice(8)))} and category = Groceries`, ['Bakery', 'Market']],
];

test('finds transactions by each thing it can search', async () => {
  const { transactions } = prepared().app;
  await expect(transactions.pending('Kiosk')).toBeVisible();
  for (const [query, found] of SEARCHES) {
    await transactions.search.fill(query);
    await transactions.search.press('Enter');
    const ours = async () => {
      const payees = await transactions.payees();
      return new Set(payees.filter((payee) => OURS.has(String(payee))));
    };
    await expect.poll(ours, query).toEqual(new Set(found));
  }
});

test('goes from the home page to every account’s transactions, without transfers', async () => {
  const { home, shell, transactions } = prepared().app;
  await home.goto();
  await home.viewAllTransactions();
  await expect(shell.heading('All transactions')).toBeVisible();
  await expect(transactions.search).toHaveValue('account = all and transfer = no');
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await expect(transactions.transaction('Interest')).toBeVisible();
  await expect(transactions.transaction('Transfer').or(transactions.collapsedTransfers)).toHaveCount(0);
});

test('says which kind of value each field needs', async () => {
  const { transactions, page } = prepared().app;
  const problems = {
    'date = lots': 'a date for date, like 2026-12-31 or last month',
    'month = lots': 'a month for month, like 2026-12 or last month',
    'day = 40': 'a day of the month, 1 to 31',
    'direction = up': 'in or out',
    'settled = maybe': 'yes or no for settled',
    'note is late': 'empty or not empty after is',
  };
  for (const [query, expected] of Object.entries(problems)) {
    await transactions.search.fill(query);
    await expect(page.getByRole('alert')).toHaveText(`Expected ${expected}`);
  }
});

test('suggests what each field could be', async () => {
  const { transactions } = prepared().app;
  const suggestions = {
    'memo = ': 'Sourdough loaf',
    'note = ': 'Birthday cake',
    'note ': 'is empty',
    'note is ': 'not empty',
    'account = ': 'Savings',
    'tag = ': 'treat',
    'direction = ': 'out',
    'settled = ': 'yes',
    'transfer = ': 'no',
    'payee in ': '[',
    'payee in [Bakery ': ']',
    'payee = bakery order ': 'by',
    'payee = bakery order by ': 'amount',
    'payee = bakery order by amount ': 'desc',
  };
  await transactions.search.click();
  for (const [query, expected] of Object.entries(suggestions)) {
    await transactions.search.fill(query);
    await expect(transactions.suggestion(expected), query).toBeVisible();
  }
  await transactions.search.fill('payee = bakery order by amount desc ');
  await expect(transactions.suggestions).toHaveCount(0);
});

test('takes a suggestion with the keyboard', async () => {
  const { transactions } = prepared().app;
  await transactions.search.fill('direction = ');
  await transactions.search.press('ArrowDown');
  await transactions.search.press('ArrowDown');
  await transactions.search.press('ArrowUp');
  await transactions.search.press('ArrowDown');
  await transactions.search.press('Enter');
  await expect(transactions.search).toHaveValue('direction = out');
});

test('picks a date from a calendar', async () => {
  const { transactions, page } = prepared().app;
  await transactions.search.fill('date = ');
  const calendar = page.getByRole('group', { name: 'Pick a date' });
  await calendar.getByRole('button', { name: 'Previous month' }).click();
  await calendar.getByRole('button', { name: 'Next month' }).click();
  await calendar.getByTitle(`${MONTH}-15`).click();
  await expect(transactions.search).toHaveValue(`date = ${MONTH}-15`);
});

test('suggests what a rule can set as it’s typed', async () => {
  const { rules, transactions } = prepared().app;
  await rules.goto();
  const { statement } = await rules.add();
  const suggestions = {
    se: 'set',
    'set ': 'category',
    'set category ': '=',
    'set category = ': 'Groceries',
    'set transfer = ': 'Savings',
    'set category = Fun ': 'where',
  };
  await statement.click();
  for (const [text, expected] of Object.entries(suggestions)) {
    await statement.fill(text);
    await expect(transactions.suggestion(expected), text).toBeVisible();
  }
});

test('leaves transfers out of the payees', async () => {
  const { payees } = prepared().app;
  await payees.goto();
  await expect(payees.payee('Bakery')).toBeVisible();
  await expect(payees.payee('Transfer')).toHaveCount(0);
});
