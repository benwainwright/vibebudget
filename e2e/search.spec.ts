import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 100 });
  const ids = await api.categories({ Everyday: ['Groceries', 'Haircut'] });
  await api.transaction({
    accountId: current,
    payee: 'Bee Barbers',
    amount: -12,
    fields: { categoryId: ids['Groceries'] },
  });
  await api.transaction({
    accountId: current,
    payee: 'Bee Barbers',
    amount: -20,
    fields: { categoryId: ids['Haircut'] },
  });
  await api.transaction({ accountId: current, payee: 'Bee Network', amount: -2.5 });
  await api.transaction({
    accountId: current,
    payee: 'Tesco',
    amount: -40,
    fields: { categoryId: ids['Groceries'] },
  });
  const app = await signedIn({ browser, api });
  await app.transactions.goto();
  return { app, api };
});

test('suggests fields, operators and the field’s own values as you type', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.search.click();
  await expect(transactions.suggestions.first()).toContainText('payee');
  await transactions.typeSearch('pay');
  await transactions.pickSuggestion('payee');
  await expect(transactions.suggestions.first()).toContainText('=');
  await transactions.pickSuggestion('=');
  await transactions.typeSearch('bee');
  await expect(transactions.suggestions).toHaveCount(2);
  await transactions.pickSuggestion('Bee Barbers');
  await expect(transactions.search).toHaveValue('payee = "Bee Barbers"');
  await expect.poll(() => transactions.payees()).toEqual(['Bee Barbers', 'Bee Barbers']);
  await app.page.screenshot({ path: 'test-results/search-values.png' });
});

test('joins clauses with and, or, not and brackets', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.typeSearch(' and (amount < 15 or not category = ');
  await expect(transactions.suggestions.first()).toContainText('none');
  await app.page.screenshot({ path: 'test-results/search-categories.png' });
  await transactions.pickSuggestion('Haircut');
  await transactions.typeSearch(')');
  await expect.poll(() => transactions.payees()).toEqual(['Bee Barbers']);
  await expect(transactions.transaction('Bee Barbers')).toContainText('-£12.00');
});

test('says what’s wrong with a query that doesn’t read', async () => {
  const { app } = prepared();
  const { transactions } = app;
  await transactions.search.fill('amount > lots');
  await expect(app.page.getByRole('alert')).toHaveText('Expected an amount for amount, like 12.50');
  await app.page.screenshot({ path: 'test-results/search-error.png' });
  await transactions.search.fill('bee');
  await expect
    .poll(() => transactions.payees())
    .toEqual(['Bee Network', 'Bee Barbers', 'Bee Barbers']);
});
