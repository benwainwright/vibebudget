import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, pounds, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const app = await signedIn({ browser, api });
  await app.accounts.goto();
  return { app, api };
});

const MONZO = 'Monzo Current Account ••1234';

test('adds an account kept by hand, on the budget', async () => {
  const { app } = prepared();
  const { accounts, budget, shell } = app;
  await accounts.add({ name: 'Joint', balance: '250' });
  await expect(accounts.account('Joint')).toContainText('£250.00');
  await shell.go('Budget');
  await expect(budget.readyToAssign).toContainText('£250.00');
  await shell.goToSetting('Accounts');
});

test('revalidates saved accounts and displays them when the server returns 304', async () => {
  const { accounts, page } = prepared().app;
  const network = await page.context().newCDPSession(page);
  await network.send('Network.enable');
  const reads: string[] = [];
  const unchanged = new Set<string>();
  network.on('Network.requestWillBeSent', ({ request, requestId }) => {
    if (request.method === 'GET' && new URL(request.url).pathname === '/api/accounts') {
      reads.push(requestId);
    }
  });
  network.on('Network.responseReceivedExtraInfo', ({ requestId, statusCode }) => {
    if (statusCode === 304) {
      unchanged.add(requestId);
    }
  });
  await accounts.goto();
  await expect(accounts.account('Joint')).toContainText('£250.00');
  await accounts.goto();
  await expect(accounts.account('Joint')).toContainText('£250.00');
  await expect.poll(() => reads.some((id) => unchanged.has(id))).toBe(true);
  await network.detach();
});

test('adds a tracking account, which stays off the budget', async () => {
  const { app } = prepared();
  const { accounts, budget, shell } = app;
  await accounts.add({ name: 'Pension', type: 'Savings', balance: '10000', onBudget: false });
  await expect(accounts.account('Pension')).toContainText('£10,000.00');
  await shell.go('Budget');
  await expect(budget.readyToAssign).toContainText('£250.00');
  await shell.goToSetting('Accounts');
});

test('renames an account', async () => {
  const { app } = prepared();
  await app.accounts.edit('Joint', { name: 'Household' });
  await expect(app.accounts.account('Household')).toBeVisible();
  await expect(app.shell.account('Household')).toBeVisible();
});

test('hides an account from the sidebar, and shows it again', async () => {
  const { app } = prepared();
  const { accounts, shell } = app;
  await accounts.menu('Pension', 'Hide from sidebar');
  await expect(shell.account('Pension')).toBeHidden();
  await shell.showHidden('accounts');
  await expect(shell.account('Pension')).toBeVisible();
  await accounts.menu('Pension', 'Show in sidebar');
  await expect(shell.account('Pension')).toBeVisible();
});

test('closes an account', async () => {
  const { app } = prepared();
  await app.accounts.edit('Pension', { closed: true });
  await expect(app.accounts.account('Pension')).toContainText('Closed');
});

test('says so when access is refused at Monzo, linking nothing', async () => {
  const { app } = prepared();
  const { accounts, page } = app;
  await accounts.goto();
  await accounts.refuseAtMonzo();
  await accounts.linkMonzo();
  await expect(page.getByText('Couldn’t link Monzo')).toBeVisible();
  await expect(page.getByText('You declined access in Monzo')).toBeVisible();
  await page.getByRole('link', { name: 'Go to Accounts' }).click();
  await expect(accounts.account('Household')).toBeVisible();
  await expect(accounts.accountsNamedLike('Monzo')).toHaveCount(0);
});

test('matches the bank’s balance when the app’s differs', async () => {
  const { app, api } = prepared();
  const { accounts, home } = app;
  const [linked] = await api.linkMonzo();
  await app.reload();
  await expect(accounts.account(MONZO)).toContainText('£1,204.40');
  const typed = { accountId: linked, payee: 'Window cleaner', amount: pounds(-15), date: TODAY };
  await api.call({ method: 'POST', path: '/transactions/by-hand', data: typed });
  await home.goto();
  await home.openWaiting('Window cleaner');
  await home.notFromBank();
  await expect(home.waitingFor('Window cleaner')).toHaveCount(0);

  await accounts.goto();
  await expect(accounts.balanceCheck(MONZO)).toContainText('Bank says £1,204.40');
  await accounts.matchBank(MONZO);
  await expect(accounts.balanceCheck(MONZO)).toHaveCount(0);
  await expect(accounts.account(MONZO)).toContainText('£1,204.40');
});

test('unlinks a bank account, keeping it and its transactions', async () => {
  const { app } = prepared();
  const { accounts } = app;
  await accounts.unlink(MONZO);
  await expect(accounts.account(MONZO)).toContainText('Not linked');
  await expect(accounts.account(MONZO)).toContainText('£1,204.40');
});

test('linking the same bank account again picks it back up', async () => {
  const { app, api } = prepared();
  const { accounts } = app;
  await api.linkMonzo();
  await app.reload();
  await expect(accounts.account(MONZO)).toHaveCount(1);
  await expect(accounts.account(MONZO)).toContainText('Synced');
  await expect(accounts.account(MONZO)).toContainText('£1,204.40');
});

test('deletes an account and its transactions', async () => {
  const { app } = prepared();
  await app.accounts.delete('Household');
  await expect(app.accounts.account('Household')).toHaveCount(0);
  await expect(app.shell.account('Household')).toHaveCount(0);
});
