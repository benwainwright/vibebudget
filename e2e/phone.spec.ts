import { devices, expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// What's done from the home page on a phone: giving transactions a category
// one after another, and every page fitting across the screen.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const current = (await api.account('Current', 200)).id;
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'] });
  await api.assign(ids.Groceries as string, 50);
  await api.assign(ids.Fun as string, 10);
  await api.target(ids.Groceries as string, 80);
  await api.schedule({
    name: 'Weekly shop delivery pass',
    categoryId: ids.Groceries,
    amount: -700,
    anchorDate: new Date().toISOString().slice(0, 10),
  });
  await api.transaction(current, 'Bakery', -4);
  await api.transaction(current, 'Cinema', -12);
  await api.transaction(current, 'Birthday money', 30);
  const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
  app = await App.signedIn(browser, api, { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent });
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('puts a transaction in a category from the home page, saying what each would have left', async () => {
  const { home, categorise } = app;
  await home.categorise('Cinema');
  await expect(categorise.panel('Cinema')).toBeVisible();
  await expect(categorise.item).toContainText('-£12.00');
  await expect(categorise.item).toContainText('of 3');
  await expect(categorise.choice('Fun')).toHaveAccessibleDescription('Would be £2.00 overspent');
  // Money going out is never income.
  await expect(categorise.choice('Ready to Assign')).toHaveCount(0);
  await categorise.search.fill('fu');
  await expect(categorise.choice('Groceries')).toHaveCount(0);
  await categorise.choice('Fun').click();
  await expect(app.page.getByText('Put Cinema in Fun')).toBeVisible();
});

test('goes on to the next, skipping one, until every transaction has a category', async () => {
  const { home, categorise, page } = app;
  // Straight on to one of the two left, whichever it is, with the search emptied.
  const next = categorise.panel(/^Categorise (Bakery|Birthday money)$/);
  await expect(next).toBeVisible();
  await expect(categorise.item).toContainText('of 2');
  await expect(categorise.search).toHaveValue('');
  if (await categorise.panel('Bakery').isVisible()) await categorise.skip();
  await expect(categorise.panel('Birthday money')).toBeVisible();
  await categorise.choice('Ready to Assign').click();
  await expect(categorise.panel('Bakery')).toBeVisible();
  await expect(categorise.item).toContainText('1 of 1');
  await categorise.choice('Groceries').click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/');
  await expect(home.toCategorise).toHaveCount(0);
  await app.reload();
  await expect(home.heading).toBeVisible();
  await expect(home.overspent).toContainText('£2.00 over');
  await expect(home.toCategorise).toHaveCount(0);
});

test('edits a recent transaction from the home page, category and all', async () => {
  const { home, page } = app;
  await expect(home.recentOne('Cinema')).toContainText('Fun');
  await home.editRecent('Bakery', { name: 'Corner bakery', category: 'Fun' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(home.recentOne('Corner bakery')).toContainText('Fun');
  await home.editRecent('Corner bakery', { name: 'Bakery', category: 'Groceries' });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await app.reload();
  await expect(home.recentOne('Bakery')).toContainText('Groceries');
});

test('keeps each recent transaction to one line, however narrow the card', async () => {
  const { home, page } = app;
  const phone = page.viewportSize() as { width: number; height: number };
  for (const width of [320, phone.width, 768, 1000, 1200]) {
    await page.setViewportSize({ ...phone, width });
    for (const payee of ['Bakery', 'Cinema']) {
      await expect.poll(async () => (await home.recentOne(payee).boundingBox())?.height, `${payee} at ${width}px`).toBeLessThan(32);
    }
  }
  await page.setViewportSize(phone);
});

test('counts what was categorised in the budget', async () => {
  const { budget } = app;
  await budget.goto();
  await expect(budget.available('Fun')).toHaveText('-£2.00');
  await expect(budget.available('Groceries')).toHaveText('£46.00');
  // £200 and £30 in, less the £60 assigned.
  await expect(budget.readyToAssign).toContainText('£170.00');
});

test('fits every page across the screen', async () => {
  const { page } = app;
  const pages = [
    '/',
    '/budget',
    '/transactions',
    '/accounts',
    '/settings',
    '/settings/scheduled',
    '/scheduled/coming-up',
    '/settings/categories',
    '/settings/payees',
    '/settings/rules',
    '/settings/pots',
    '/settings/notifications',
    '/settings/data',
    '/settings/access',
    '/reports',
    '/reports?tab=forecast&months=12',
    '/history',
    '/history?show=auto',
  ];
  const tooWide: string[] = [];
  for (const path of pages) {
    await page.goto(path);
    // The first heading is the app's own name; the page's comes with it.
    await expect(page.getByRole('heading').nth(1)).toBeVisible();
    await page.waitForLoadState('networkidle');
    const over = await page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    if (over > 0) tooWide.push(`${path} by ${over}px`);
  }
  expect(tooWide).toEqual([]);
});
