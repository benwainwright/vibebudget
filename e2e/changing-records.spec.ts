import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { daysFromToday, findYesterdayInThisMonth } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds, TODAY } from './support.ts';

const OLD_BACKUP = 'test-results/old-backup.json';

type Row = Record<string, unknown>;

interface Backup {
  tables: Record<string, Row[]>;
}

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 1000 });
  const { id: savings } = await api.account({ name: 'Savings' });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun', 'Old', 'Phone'] });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  await app.home.heading.waitFor();
  const searchFor = async (accountId: string, query: string) => {
    await app.transactions.goto(accountId);
    await app.transactions.search.fill(query);
    await app.transactions.search.press('Enter');
  };
  const splitBetween = async (transactionId: string, parts: Record<string, unknown>[]) =>
    api.call({
      method: 'PUT',
      path: `/transactions/${transactionId}/splits`,
      data: { splits: parts.map((part) => ({ payee: '', transferAccountId: null, ...part })) },
    });
  return { app, api, cash, savings, ids, searchFor, splitBetween };
});

test('moves the other side of a split along with its date', async () => {
  const { app, api, cash, savings, ids, searchFor, splitBetween } = prepared();
  const { transactions, page } = app;
  const { id } = await api.transaction({ accountId: cash, payee: 'Market', amount: -30 });
  await splitBetween(id, [
    { categoryId: ids['Groceries'], amount: pounds(-10) },
    { categoryId: 'transfer', amount: pounds(-20), transferAccountId: savings },
  ]);
  const earlier = daysFromToday(-3);
  await transactions.goto(cash);
  await transactions.menu('Market', 'Edit');
  const form = page.getByRole('form', { name: 'Edit transaction' });
  await form.getByLabel('Date').fill(earlier);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();
  await searchFor(savings, `date = ${earlier}`);
  await expect(page.getByRole('cell', { name: '£20.00' }).first()).toBeVisible();
});

test('takes away the other side of a split that is undone', async () => {
  const { app, api, cash, savings, ids, splitBetween } = prepared();
  const { transactions, page } = app;
  const { id } = await api.transaction({ accountId: cash, payee: 'Car boot sale', amount: -26 });
  await splitBetween(id, [
    { categoryId: ids['Groceries'], amount: pounds(-10) },
    { categoryId: 'transfer', amount: pounds(-16), transferAccountId: savings },
  ]);
  await transactions.goto(savings);
  await expect(page.getByRole('cell', { name: '£16.00' }).first()).toBeVisible();
  await transactions.goto(cash);
  await transactions.undoSplit('Car boot sale');
  await transactions.goto(savings);
  await expect(transactions.transactions.or(transactions.empty).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '£16.00' })).toHaveCount(0);
});

test('deletes a category without moving what was in it', async () => {
  const { app, api, cash, ids, splitBetween } = prepared();
  const { budget, transactions, rules, scheduled, page } = app;
  const old = ids['Old'];
  const { id: split } = await api.transaction({ accountId: cash, payee: 'Department store', amount: -30 });
  await splitBetween(split, [
    { categoryId: old, amount: pounds(-10) },
    { categoryId: ids['Fun'], amount: pounds(-20) },
  ]);
  await api.transaction({ accountId: cash, payee: 'Kiosk', amount: -3, fields: { categoryId: old } });
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Only the category', query: 'payee = kiosk', categoryId: old } });
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Memo too', query: 'payee = kiosk', categoryId: old, memo: 'Paper' } });
  const { id: schedule } = await api.schedule({ name: 'Papers', amount: pounds(-10), anchorDate: TODAY, categoryId: old });
  const splits = [old, ids['Fun']].map((categoryId) => ({ categoryId, amount: pounds(-5) }));
  const change = { date: TODAY, amount: pounds(-10), splits };
  await api.call({ method: 'PUT', path: `/recurring/${schedule}/changes/${TODAY}`, data: change });

  await budget.goto();
  await budget.delete({ name: 'Old', warning: 'Delete Old?' });
  await transactions.goto(cash);
  await expect(transactions.category('Kiosk')).toHaveText('Choose category');
  await expect(transactions.category('Department store')).toHaveText('Choose category');
  await rules.goto();
  await expect(rules.rule('Memo too')).toBeVisible();
  await expect(rules.rule('Only the category')).toHaveCount(0);
  await scheduled.goto();
  await expect(scheduled.schedule('Papers')).toBeVisible();
  await expect(page.getByText('Old', { exact: true })).toHaveCount(0);
});

test('puts what a rule already categorised in its new category', async () => {
  const { app, api, cash, ids } = prepared();
  const { rules, transactions } = app;
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Films', query: 'payee ~ cinema', categoryId: ids['Groceries'] } });
  await api.transaction({ accountId: cash, payee: 'Cinema', amount: -9 });
  await api.call({ method: 'POST', path: '/rules/apply' });
  await rules.goto();
  const form = await rules.edit('Films');
  await form.statement.fill('set category = Fun where payee ~ cinema');
  await form.name.click();
  await form.dialog.getByRole('switch', { name: 'Apply to transactions that already have a category' }).click();
  await form.saveAndApply();
  await expect(form.dialog).toBeHidden();
  await transactions.goto(cash);
  await expect(transactions.category('Cinema')).toHaveText('Fun');
});

test('merges payees with quotes in their names, adding to an earlier merge', async () => {
  const { app, api, cash, ids } = prepared();
  const { payees, rules } = app;
  const names = ['Joe "The" Baker', 'Joes', 'Joe Ltd'];
  for (const payee of names) {
    await api.transaction({ accountId: cash, payee, amount: -4, fields: { categoryId: ids['Groceries'] } });
  }
  await payees.goto();
  await payees.merge(['Joe "The" Baker', 'Joes'], 'Joe');
  await expect(payees.payee('Joes')).toHaveCount(0);
  await payees.merge(['Joe', 'Joe Ltd'], 'Joe');
  await expect(payees.payee('Joe Ltd')).toHaveCount(0);
  await expect(payees.payee('Joe')).toBeVisible();
  await rules.goto();
  await expect(rules.rules.filter({ hasText: 'Joe Ltd' })).toContainText('Joes');
  await expect(rules.rules.filter({ hasText: 'Joe Ltd' })).toHaveCount(1);
});

test('renames one payee, adding a rule for later ones', async () => {
  const { app, api, cash, ids } = prepared();
  const { payees, rules } = app;
  await api.transaction({ accountId: cash, payee: 'SQ *KIOSK 42', amount: -4, fields: { categoryId: ids['Groceries'] } });
  await payees.goto();
  await payees.rename('SQ *KIOSK 42', 'Kiosk');
  await expect(payees.payee('SQ *KIOSK 42')).toHaveCount(0);
  await expect(payees.payee('Kiosk')).toContainText('A rule renames to this');
  await rules.goto();
  await expect(rules.rules.filter({ hasText: 'Rename to Kiosk' })).toContainText('SQ *KIOSK 42');
});

test('lists split and whole transactions behind a category and a report, newest first', async () => {
  const { app, api, cash, ids, splitBetween } = prepared();
  const { budget, reports, page } = app;
  for (const [payee, date] of [
    ['Cafe', findYesterdayInThisMonth()],
    ['Cafe', TODAY],
  ] as const) {
    await api.transaction({ accountId: cash, payee, amount: -4, fields: { categoryId: ids['Phone'], date } });
  }
  const { id } = await api.transaction({ accountId: cash, payee: 'Stall', amount: -10 });
  await splitBetween(id, [
    { categoryId: ids['Phone'], amount: pounds(-6) },
    { categoryId: ids['Fun'], amount: pounds(-4) },
  ]);
  await budget.goto();
  await expect(await budget.openActivity('Phone')).toContainText(/Stall.*Cafe.*Cafe/);
  await page.goto('/reports');
  await reports.spendingOn('Phone').getByRole('button', { name: /£/ }).first().click();
  await expect(reports.activity).toContainText(['Stall', 'Cafe', 'Cafe']);
});

test('goes on to older transactions at the end of a long list, in any order', async () => {
  const { app, api, savings } = prepared();
  const { transactions, page } = app;
  const { id: long } = await api.account({ name: 'Long' });
  await Promise.all(
    Array.from({ length: 130 }, async (_unused, index) =>
      api.transaction({
        accountId: long,
        payee: `Payee ${String(index).padStart(3, '0')}`,
        amount: -1,
        fields: { date: daysFromToday(-index) },
      }),
    ),
  );
  const readToEnd = async () => {
    await expect(async () => {
      await page.mouse.wheel(0, 5000);
      await expect(transactions.transaction('Payee 129')).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 15_000 });
  };
  await transactions.goto(long);
  await expect(transactions.transactions.first()).toBeVisible();
  await page.mouse.move(700, 500);
  await readToEnd();
  await transactions.goto(savings);
  await transactions.goto(long);
  await transactions.sortBy('payee');
  await readToEnd();
});

test('skips a transaction while categorising', async () => {
  const { app, api, cash } = prepared();
  const { home, categorise } = app;
  for (const payee of ['Tailor', 'Cobbler']) {
    await api.transaction({ accountId: cash, payee, amount: -7 });
  }
  await home.goto();
  await home.categorise('Tailor');
  await expect(categorise.panel('Tailor')).toBeVisible();
  await categorise.skip();
  await expect(categorise.panel('Tailor')).toHaveCount(0);
  await expect(categorise.item).toBeVisible();
});

test('imports a backup from before rules and schedules were written as searches', async () => {
  const { app, api, cash } = prepared();
  const { data, rules, scheduled, page } = app;
  const text = { type: 'text', field: 'payee', operator: 'is' };
  const conditionsOf: Record<string, Row[]> = {
    Shops: [
      { ...text, value: 'Shop' },
      { type: 'amount', direction: 'outflow', min: 500, max: null },
      { ...text, operator: 'contains', value: 'Corner store', join: 'or' },
    ],
    Early: [
      { type: 'day_of_month', from: 1, to: 5 },
      { type: 'date', from: '2020-01-01', to: '2030-01-01' },
      { type: 'account', accountId: cash },
    ],
    Others: [{ ...text, value: 'Shop', not: true }],
  };
  for (const name of Object.keys(conditionsOf)) {
    await api.call({ method: 'POST', path: '/rules', data: { name, query: 'amount > 1', memo: name } });
  }
  await api.schedule({ name: 'Loan', amount: pounds(-50), anchorDate: '2026-01-10', query: 'payee = Lender' });

  await data.goto();
  const download = await data.export();
  await download.saveAs(OLD_BACKUP);
  const backup = JSON.parse(await readFile(OLD_BACKUP, 'utf8')) as Backup;
  const older = {
    ...backup,
    tables: {
      ...backup.tables,
      rules: backup.tables['rules']?.map((rule) => ({ ...rule, conditions: conditionsOf[String(rule['name'])] })),
      recurringTransactions: backup.tables['recurringTransactions']?.map((schedule) => ({
        ...schedule,
        matchFrom: '2026-01-05',
        endDate: '2040-01-10',
      })),
    },
  };
  await writeFile(OLD_BACKUP, JSON.stringify(older));
  const confirm = await data.import(OLD_BACKUP);
  await confirm.getByRole('button', { name: 'Replace everything' }).click();
  await expect(data.notice(/^Imported \d+ transactions? in/)).toBeVisible();

  await rules.goto();
  await expect(rules.rule('Shops')).toContainText('(payee = Shop and direction = out and amount >= 5.00) or payee ~ "Corner store"');
  await expect(rules.rule('Early')).toContainText('day >= 1 and day <= 5 and date >= 2020-01-01 and date <= 2030-01-01 and account = Cash');
  await expect(rules.rule('Others')).toContainText('not payee = Shop');
  await scheduled.goto();
  await expect(scheduled.schedule('Loan')).toContainText('payee = Lender and date >= 2026-01-05 and date <= 2040-01');
  await expect(page.getByText('couldn’t be shown')).toHaveCount(0);
});
