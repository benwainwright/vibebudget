import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, MONTH } from './support.ts';

// Covering an overspent category, warned which bills taking money would put at risk.
let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const current = (await api.account('Current', 200)).id;
  const ids = await api.categories({ Bills: ['House', 'Car'], Everyday: ['Food'], Holidays: ['Trip'] });
  await api.assign(ids.House as string, 40);
  await api.assign(ids.Car as string, 90);
  await api.assign(ids.Trip as string, 70);
  await api.transaction(current, 'Supermarket', -15, { categoryId: ids.Food });
  await api.schedule({ name: 'Rent', categoryId: ids.House, amount: -3000, anchorDate: `${MONTH}-28` });
  await api.schedule({ name: 'Insurance', categoryId: ids.Car, amount: -2000, anchorDate: `${MONTH}-28` });
  app = await App.signedIn(browser, api);
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('says which bills taking money would put at risk', async () => {
  const { home, cover } = app;
  await home.cover('Food');
  await cover.amount.fill('15');
  await expect(cover.source('Car')).toHaveAccessibleDescription('Its £20.00 of bills stay covered. £70.00 is spare.');
  await cover.amount.fill('20');
  await expect(cover.source('House')).toHaveAccessibleDescription(/^Puts Rent at risk, due .*: its bills would be £10\.00 short$/);
  // House's group is listed last while its rent is at risk.
  await expect.poll(() => cover.groups()).toEqual(['Holidays', 'Bills']);
  await cover.amount.fill('10');
  await expect.poll(() => cover.groups()).toEqual(['Bills', 'Holidays']);
  await expect(cover.source('House')).toHaveAccessibleDescription('Its £30.00 of bills stay covered. £10.00 is spare.');
  await cover.takeFrom('Car');
  await expect(app.page.getByText('Moved £10.00 from Car to Food')).toBeVisible();
});

test('covers over the home page, and closes back to it', async () => {
  const { home, page } = app;
  const cover = page.getByRole('dialog', { name: 'Cover Food' });
  await expect(home.heading).toBeVisible();
  await cover.getByRole('button', { name: 'Close' }).click();
  await expect(cover).toHaveCount(0);
  await expect(page).toHaveURL('/');
  // The back button closes it too.
  await home.cover('Food');
  await expect(cover).toBeVisible();
  await page.goBack();
  await expect(cover).toHaveCount(0);
  await expect(home.heading).toBeVisible();
});
