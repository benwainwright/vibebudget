import { devices, expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Groceries', 'Eating out', 'Fun money'] });
  const [monzo] = (await api.linkMonzo()) as [string];
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 300 });
  await api.assign({ categoryId: ids['Eating out'] as string, amount: 80 });
  await api.assign({ categoryId: ids['Fun money'] as string, amount: 50 });
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  const app = await signedIn({ browser, api, options: { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } });
  await app.home.goto();
  return { app, api, monzo };
});

async function addByHand({ amount, payee, category }: { amount: string; payee: string; category: string }) {
  const { app } = prepared();
  await app.home.add();
  await app.newTransaction.fill({ amount, payee, category });
  await app.newTransaction.submit();
  await expect(app.page.getByText(/^Added/).first()).toBeVisible();
  await app.newTransaction.closed();
}

test('only puts the cursor in a field once it’s on the screen, so an iPhone has no need to scroll the page', async () => {
  const { app } = prepared();
  const { home, newTransaction, page } = app;
  await page.evaluate(`
    window.below = [];
    document.addEventListener('focusin', ({ target }) => {
      if (target.matches('input')) window.below.push(target.getBoundingClientRect().bottom - window.innerHeight);
    });
  `);
  await home.add();
  await expect(newTransaction.amount).toBeFocused();
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await expect(page.getByLabel('Search categories')).toBeFocused();
  const below = await page.evaluate<number[]>('window.below');
  expect(below).toHaveLength(2);
  expect(Math.max(...below)).toBeLessThan(0);
  await home.goto();
});

test('adds a transaction from the round button, with a category found by searching', async () => {
  const { app } = prepared();
  const { home, newTransaction, shell } = app;
  await home.add();
  await expect(shell.heading('Add a transaction')).toBeVisible();
  await newTransaction.amount.fill('12.50');
  await newTransaction.payee.fill('Pret');
  await newTransaction.searchCategories('Category', 'eat');
  await expect(newTransaction.categoryOption('Eating out')).toContainText('£80.00');
  await expect(newTransaction.categoryOption('Groceries')).toHaveCount(0);
  await newTransaction.categoryOption('Eating out').click();
  await expect(newTransaction.categoryButton).toContainText('Eating out');
  await newTransaction.submit();
  await expect(app.page.getByText('Added. It waits on the home page until the bank’s transaction pairs with it.')).toBeVisible();
  await newTransaction.closed();
  await expect(home.waitingFor('Pret')).toContainText('Eating out');
});

test('pairs by itself with the bank’s transaction when it arrives, taking the bank’s amount', async () => {
  const { app, api, monzo } = prepared();
  const { home, transactions } = app;
  await api.bankSends({ amount: '-12.80', name: 'Pret A Manger' });
  await api.sync(monzo);
  await app.reload();
  await expect(home.waitingFor('Pret')).toHaveCount(0);
  await transactions.goto(monzo);
  await expect(transactions.transaction('Pret')).toContainText('-£12.80');
  await expect(transactions.category('Pret')).toHaveValue('Eating out');
  await expect(transactions.transaction('Pret A Manger')).toHaveCount(0);
  await home.goto();
});

test('splits a transaction between categories and payees', async () => {
  const { app } = prepared();
  const { home, newTransaction } = app;
  await home.add();
  await newTransaction.fill({ amount: '30', payee: 'Tesco', category: 'Groceries' });
  await newTransaction.split();
  await newTransaction.partAmount(1).fill('20');
  await expect(newTransaction.splitLeft).toContainText('£10.00 still to split');
  await newTransaction.chooseCategory('Fun money', { button: 'Category for part 2' });
  await newTransaction.partAmount(2).fill('10');
  await newTransaction.partPayee(2).fill('Toy shop');
  await expect(newTransaction.splitLeft).toContainText('The parts add up');
  await newTransaction.submit();
  await newTransaction.closed();
  await expect(home.waitingFor('Tesco')).toContainText('Split');
});

test('pairs a split by hand, changing its parts to the bank’s amount first', async () => {
  const { app, api, monzo } = prepared();
  const { home, newTransaction, transactions } = app;
  await api.bankSends({ amount: '-32.00', name: 'Tesco Stores' });
  await api.sync(monzo);
  await app.reload();
  await home.openWaiting('Tesco');
  await home.pairWith('Tesco Stores');

  await expect(app.page.getByText('The bank says £32.00, not £30.00')).toBeVisible();
  await expect(newTransaction.amount).toBeDisabled();
  await newTransaction.pairWithBank();
  await expect(newTransaction.splitLeft).toContainText('£2.00 still to split');
  await newTransaction.partAmount(1).fill('22');
  await newTransaction.pairWithBank();
  await expect(app.page.getByText('Paired with the bank’s transaction')).toBeVisible();
  await expect(home.waitingFor('Tesco')).toHaveCount(0);

  await transactions.goto(monzo);
  await expect(transactions.transaction('Tesco')).toContainText('-£32.00');
  await expect(transactions.category('Tesco')).toHaveValue('Split: Groceries, Fun money (Toy shop)');
  await home.goto();
});

test('keeps one that won’t come from the bank, and deletes one added by mistake', async () => {
  const { app, monzo } = prepared();
  const { home, transactions } = app;
  await addByHand({ amount: '15', payee: 'Window cleaner', category: 'Fun money' });
  await addByHand({ amount: '9.99', payee: 'Oops', category: 'Groceries' });
  await transactions.goto(monzo);
  await expect(transactions.transaction('Window cleaner')).toHaveCount(0);
  await home.goto();

  await home.openWaiting('Window cleaner');
  await home.notFromBank();
  await expect(home.waitingFor('Window cleaner')).toHaveCount(0);

  await home.openWaiting('Oops');
  await home.deleteWaiting();
  await expect(home.waiting).toHaveCount(0);

  await transactions.goto(monzo);
  await expect(transactions.transaction('Window cleaner')).toContainText('-£15.00');
  await expect(transactions.transaction('Oops')).toHaveCount(0);
});

test('pairs with a card payment the bank hasn’t settled yet', async () => {
  const { app } = prepared();
  const { home, newTransaction } = app;
  await home.goto();
  await home.add();
  await newTransaction.fill({ amount: '3.40', payee: 'Flat white', category: 'Eating out' });
  await newTransaction.submit();
  await newTransaction.closed();
  await home.openWaiting('Flat white');
  await home.pairWithPending('Coffee Cart');
  await expect(app.page.getByText('Paired with the pending payment. It counts once the payment settles.')).toBeVisible();
  await expect(home.waiting).toHaveCount(0);
});

test('shows the paired payment as pending, then as the bank settles it', async () => {
  const { app, api, monzo } = prepared();
  const { home, transactions } = app;
  await transactions.goto(monzo);
  await expect(transactions.pending('Flat white')).toContainText('Typed in');
  await expect(transactions.pendingCategory('Flat white')).toHaveValue('Eating out');

  await api.settlePending();
  await api.sync(monzo);
  await app.reload();
  await expect(transactions.pending('Flat white')).toHaveCount(0);
  await expect(transactions.transaction('Flat white')).toContainText('-£3.50');
  await expect(transactions.category('Flat white')).toHaveValue('Eating out');
  await expect(transactions.transaction('Coffee Cart')).toHaveCount(0);
  await home.goto();
});

test('moves between pages with the tabs along the bottom', async () => {
  const { app } = prepared();
  const { shell, budget, transactions, home } = app;
  await shell.tab('Budget');
  await expect(budget.readyToAssign).toBeVisible();
  await shell.tab('Accounts');
  await expect(shell.heading('Accounts')).toBeVisible();
  await shell.tab('Transactions');
  await expect(transactions.transaction('Pret')).toBeVisible();
  await shell.tab('Reports', { more: true });
  await expect(shell.heading('Reports')).toBeVisible();
  await shell.tab('Home');
  await expect(home.heading).toBeVisible();
});
