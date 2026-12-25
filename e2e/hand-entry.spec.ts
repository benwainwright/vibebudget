import { devices, expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Adding a transaction by hand on a phone, and pairing it with the bank's
// when that arrives: by itself, by hand, and by changing a split to match.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let monzo: string;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const ids = await api.categories({ Everyday: ['Groceries', 'Eating out', 'Fun money'] });
  [monzo] = (await api.linkMonzo()) as [string];
  await api.assign(ids.Groceries as string, 300);
  await api.assign(ids['Eating out'] as string, 80);
  await api.assign(ids['Fun money'] as string, 50);
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  app = await App.signedIn(browser, api, { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent });
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

/** Adds a transaction from the round button, and waits to be back on the home page. */
async function addByHand(amount: string, payee: string, category: string) {
  await app.home.add();
  await app.addTransaction.fill({ amount, payee, category });
  await app.addTransaction.submit();
  // The notice from one added just before can still be showing, so look for one, and for the form to have gone.
  await expect(app.page.getByText(/^Added/).first()).toBeVisible();
  await app.addTransaction.closed();
}

test('only puts the cursor in a field once it’s on the screen, so an iPhone has no need to scroll the page', async () => {
  const { home, addTransaction, page } = app;
  // How far below the screen each field was when it took the cursor.
  await page.evaluate(`
    window.below = [];
    document.addEventListener('focusin', ({ target }) => {
      if (target.matches('input')) window.below.push(target.getBoundingClientRect().bottom - window.innerHeight);
    });
  `);
  await home.add();
  await expect(addTransaction.amount).toBeFocused();
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await expect(page.getByLabel('Search categories')).toBeFocused();
  const below = await page.evaluate<number[]>('window.below');
  expect(below).toHaveLength(2);
  expect(Math.max(...below)).toBeLessThan(0);
  await home.goto();
});

test('adds a transaction from the round button, with a category found by searching', async () => {
  const { home, addTransaction, shell } = app;
  await home.add();
  await expect(shell.heading('Add a transaction')).toBeVisible();
  await addTransaction.amount.fill('12.50');
  await addTransaction.payee.fill('Pret');
  await addTransaction.searchCategories('Category', 'eat');
  // Each category says what it has left.
  await expect(addTransaction.categoryOption('Eating out')).toContainText('£80.00');
  await expect(addTransaction.categoryOption('Groceries')).toHaveCount(0);
  await addTransaction.categoryOption('Eating out').click();
  await expect(addTransaction.categoryButton).toContainText('Eating out');
  await addTransaction.submit();
  await expect(app.page.getByText('Added. It waits on the home page until the bank’s transaction pairs with it.')).toBeVisible();
  await addTransaction.closed();
  await expect(home.waitingFor('Pret')).toContainText('Eating out');
});

test('pairs by itself with the bank’s transaction when it arrives, taking the bank’s amount', async () => {
  const { home, transactions } = app;
  await api.bankSends('-12.80', 'Pret A Manger');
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
  const { home, addTransaction } = app;
  await home.add();
  await addTransaction.fill({ amount: '30', payee: 'Tesco', category: 'Groceries' });
  await addTransaction.split();
  await addTransaction.partAmount(1).fill('20');
  await expect(addTransaction.splitLeft).toContainText('£10.00 still to split');
  await addTransaction.chooseCategory('Fun money', { button: 'Category for part 2' });
  await addTransaction.partAmount(2).fill('10');
  await addTransaction.partPayee(2).fill('Toy shop');
  await expect(addTransaction.splitLeft).toContainText('The parts add up');
  await addTransaction.submit();
  await addTransaction.closed();
  await expect(home.waitingFor('Tesco')).toContainText('Split');
});

test('pairs a split by hand, changing its parts to the bank’s amount first', async () => {
  const { home, addTransaction, transactions } = app;
  // Not the same amount, so a split waits to be paired by hand.
  await api.bankSends('-32.00', 'Tesco Stores');
  await api.sync(monzo);
  await app.reload();
  await home.openWaiting('Tesco');
  await home.pairWith('Tesco Stores');

  await expect(app.page.getByText('The bank says £32.00, not £30.00')).toBeVisible();
  await expect(addTransaction.amount).toBeDisabled();
  await addTransaction.pairWithBank();
  await expect(addTransaction.splitLeft).toContainText('£2.00 still to split');
  await addTransaction.partAmount(1).fill('22');
  await addTransaction.pairWithBank();
  await expect(app.page.getByText('Paired with the bank’s transaction')).toBeVisible();
  await expect(home.waitingFor('Tesco')).toHaveCount(0);

  await transactions.goto(monzo);
  await expect(transactions.transaction('Tesco')).toContainText('-£32.00');
  await expect(transactions.category('Tesco')).toHaveValue('Split: Groceries, Fun money (Toy shop)');
  await home.goto();
});

test('keeps one that won’t come from the bank, and deletes one added by mistake', async () => {
  const { home, transactions } = app;
  await addByHand('15', 'Window cleaner', 'Fun money');
  await addByHand('9.99', 'Oops', 'Groceries');
  // Until then, they count towards nothing.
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

test('pairs with a card payment the bank hasn’t settled yet, which it becomes when it settles', async () => {
  const { home, addTransaction, transactions } = app;
  await home.goto();
  await home.add();
  await addTransaction.fill({ amount: '3.40', payee: 'Flat white', category: 'Eating out' });
  await addTransaction.submit();
  await addTransaction.closed();
  // The bank's payment is for a little more, to a payee that looks different, so it's paired by hand.
  await home.openWaiting('Flat white');
  await home.pairWithPending('Coffee Cart');
  await expect(app.page.getByText('Paired with the pending payment. It counts once the payment settles.')).toBeVisible();
  await expect(home.waiting).toHaveCount(0);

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
