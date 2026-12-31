import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.account({ name: 'Current', startingBalance: 200 });
  const ids = await api.categories({ Everyday: ['Food', 'Fun', 'Travel'] });
  await api.assign({ categoryId: ids['Food'] as string, amount: 50 });
  const app = await signedIn({ browser, api });
  await app.budget.goto();
  await app.budget.assigned('Food').waitFor();
  return { app, api };
});

test('keeps what was changed offline, and saves it once back online', async () => {
  const { app } = prepared();
  const { budget, offline, page } = app;
  await offline.start();
  await budget.assign('Food', '60');
  await expect(offline.status).toContainText('Offline');
  await budget.assign('Fun', '20');
  await expect(offline.status).toContainText('2 to save');
  await expect(budget.available('Food')).toContainText('60.00');
  await offline.open();
  await expect(offline.change('Assign £60.00 to Food')).toContainText('Waiting to be saved');
  await expect(offline.change('Assign £20.00 to Fun')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(offline.panel).toHaveCount(0);
  await offline.stop();
  await expect(page.getByText('Saved 2 changes made while you were offline')).toBeVisible();
  await expect(offline.status).toBeEmpty();
  await app.reload();
  await expect(budget.assigned('Food')).toHaveValue('60.00');
  await expect(budget.assigned('Fun')).toHaveValue('20.00');
});

test('asks which to keep when the same thing was changed on another device', async ({ browser }) => {
  const { app, api } = prepared();
  const { budget, offline } = app;
  const phone = await signedIn({ browser, api });
  await offline.start();
  await budget.assign('Food', '70');
  await budget.assign('Fun', '30');
  await expect(offline.status).toContainText('2 to save');
  await phone.budget.goto();
  await phone.budget.assign('Food', '55');
  await phone.budget.assign('Fun', '25');
  await expect(phone.budget.available('Fun')).toContainText('25.00');
  await expect(phone.offline.status).toBeEmpty();
  await offline.stop();
  await expect(offline.status).toContainText('2 changes not saved');
  await offline.open();
  await offline.settle('to Food', 'Use mine');
  await offline.settle('to Fun', 'Keep the other');
  await expect(offline.panel).toContainText('Everything is saved.');
  await phone.reload();
  await expect(phone.budget.assigned('Food')).toHaveValue('70.00');
  await expect(phone.budget.assigned('Fun')).toHaveValue('25.00');
  await expect(budget.assigned('Fun')).toHaveValue('25.00');
  await phone.close();
});

test('shows a payment typed in offline straight away, and adds it only once', async () => {
  const { app } = prepared();
  const { offline, newTransaction, transactions, page } = app;
  await transactions.goto();
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await expect(newTransaction.amount).toBeVisible();
  await offline.start();
  await newTransaction.fill({ amount: '12.50', payee: 'Kiosk', category: 'Travel' });
  await newTransaction.submit();
  await newTransaction.closed();
  await expect(page.getByText('Kiosk')).toBeVisible();
  await offline.stop();
  await expect(page.getByText('Saved 1 change made while you were offline')).toBeVisible();
  await app.reload();
  await expect(page.getByText('Kiosk')).toHaveCount(1);
});

test('loads the home page when it’s opened before a change has finished saving', async () => {
  const { app } = prepared();
  const { budget, home, offline, page } = app;
  await budget.goto();
  await budget.assigned('Travel').waitFor();
  const cutOff = Promise.withResolvers<undefined>();
  await page.route(
    '**/api/budget/*/categories/*',
    async (route) => {
      cutOff.resolve(undefined);
      await page.waitForEvent('framenavigated');
      await route.abort();
    },
    { times: 1 },
  );
  await budget.assign('Travel', '15');
  await cutOff.promise;
  await home.goto();
  await expect(page.getByText(/^Saved 1 change made/)).toBeVisible();
  await expect(offline.status).toBeEmpty();
  await expect(home.recentOne('Kiosk')).toBeVisible();
  await expect(page.getByText(/^Couldn’t load/)).toHaveCount(0);
  await budget.goto();
  await expect(budget.assigned('Travel')).toHaveValue('15.00');
});
