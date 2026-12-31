import { requirePresent } from '@budget/core';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { boxOf, middleOf } from './pages/box.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const COUNT = 30;
const A_LITTLE = 30;
const JUST_IN_SIGHT = 5;
const ALL_IN_SIGHT = 14;

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: accountId } = await api.account({ name: 'Current', startingBalance: 200 });
  const numbers = Array.from({ length: COUNT }, (_item, index) => String(index));
  await api.categories({ Everyday: numbers.map((number) => `Category ${number}`) });
  for (const number of numbers) {
    await api.transaction({ accountId, payee: `Shop ${number}`, amount: -4 });
  }
  return { api, app: await signedIn({ browser, api, options: { reducedMotion: 'reduce' } }) };
});

const scrolled = (page: Page) => page.evaluate(() => scrollY);

const scrollDownTo = (page: Page, top: number) =>
  page.evaluate((to) => {
    document.documentElement.scrollTop = to;
  }, Math.round(top));

const heightOf = (page: Page) => requirePresent(page.viewportSize()).height;

async function cutInHalfByTheBottom(page: Page, item: Locator) {
  await expect(item).toBeVisible();
  const { top } = middleOf(await boxOf(item));
  await scrollDownTo(page, top - heightOf(page));
  return scrolled(page);
}

test('leaves the page where it is while a transaction’s menu and panel open and close', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  const row = transactions.transaction(`Shop ${String(COUNT - 1)}`);
  await expect(row).toBeVisible();
  await scrollDownTo(page, A_LITTLE);
  const { left, top } = middleOf(await boxOf(row.getByRole('cell', { name: /£/ }).first()));
  await page.mouse.click(left, top, { button: 'right' });
  const why = page.getByRole('menuitem', { name: 'Why this category?' });
  await expect(why).toBeVisible();
  await transactions.settled();
  await why.click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  await transactions.settled();
  expect(await scrolled(page)).toBe(A_LITTLE);
  await panel.getByRole('button', { name: 'Close' }).first().click();
  await expect(panel).toHaveCount(0);
  expect(await scrolled(page)).toBe(A_LITTLE);
});

test('leaves the page where it is when choosing a category on a row that’s half out of sight', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  const field = transactions.category('Shop 5');
  const before = await cutInHalfByTheBottom(page, field);
  const { left, top } = middleOf(await boxOf(field));
  await page.mouse.click(left, top - JUST_IN_SIGHT);
  await expect(page.locator('.ant-select-dropdown:visible')).toBeVisible();
  await transactions.settled();
  expect(await scrolled(page)).toBe(before);
  await page.keyboard.press('Escape');
});

test('goes only as far as the next category when Enter moves off the screen', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  const [field, next] = [budget.assigned('Category 20'), budget.assigned('Category 21')];
  await expect(next).toBeVisible();
  const { top: middle } = middleOf(await boxOf(field));
  await scrollDownTo(page, middle + ALL_IN_SIGHT - heightOf(page));
  const before = await scrolled(page);
  const { height: rowHeight } = await boxOf(budget.category('Category 21'));
  const { left, top } = middleOf(await boxOf(field));
  await page.mouse.click(left, top);
  await page.keyboard.press('Enter');
  await expect(next).toBeFocused();
  await expect(next).toBeInViewport({ ratio: 1 });
  const moved = (await scrolled(page)) - before;
  expect(moved).toBeGreaterThan(0);
  expect(moved).toBeLessThan(rowHeight * 2);
});
