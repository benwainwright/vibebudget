import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH } from './support.ts';

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  const ids = await api.categories({
    Bills: ['House', 'Car'],
    Everyday: ['Food'],
    Holidays: ['Trip'],
  });
  await api.assign({ categoryId: ids['House'] as string, amount: 40 });
  await api.assign({ categoryId: ids['Car'] as string, amount: 90 });
  await api.assign({ categoryId: ids['Trip'] as string, amount: 70 });
  await api.transaction({
    accountId: current,
    payee: 'Supermarket',
    amount: -15,
    fields: { categoryId: ids['Food'] },
  });
  await api.schedule({
    name: 'Rent',
    categoryId: ids['House'],
    amount: -3000,
    anchorDate: `${MONTH}-28`,
  });
  await api.schedule({
    name: 'Insurance',
    categoryId: ids['Car'],
    amount: -2000,
    anchorDate: `${MONTH}-28`,
  });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api };
});

test('says which bills taking money would put at risk', async () => {
  const { app } = prepared();
  const { home, cover } = app;
  await home.cover('Food');
  await cover.amount.fill('15');
  await expect(cover.source('Car')).toContainText(
    'Its £20.00 of bills stay covered. £70.00 is spare.',
  );
  await cover.amount.fill('20');
  await expect(cover.source('House')).toContainText(
    /Puts Rent at risk, due .*: its bills would be £10\.00 short/,
  );
  await expect.poll(() => cover.groups()).toEqual(['Holidays', 'Bills']);
  await cover.amount.fill('10');
  await expect.poll(() => cover.groups()).toEqual(['Bills', 'Holidays']);
  await expect(cover.source('House')).toContainText(
    'Its £30.00 of bills stay covered. £10.00 is spare.',
  );
  await cover.takeFrom('Car');
  await expect(app.page.getByText('Moved £10.00 from Car to Food')).toBeVisible();
});

test('covers over the home page, and closes back to it', async () => {
  const { app } = prepared();
  const { home, page } = app;
  const cover = page.getByRole('dialog', { name: 'Cover Food' });
  await expect(home.heading).toBeVisible();
  await cover.getByRole('button', { name: 'Close' }).click();
  await expect(cover).toHaveCount(0);
  await expect(page).toHaveURL('/');
  await home.cover('Food');
  await expect(cover).toBeVisible();
  await page.goBack();
  await expect(cover).toHaveCount(0);
  await expect(home.heading).toBeVisible();
});
