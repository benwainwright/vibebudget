import { required } from '@budget/core';
import { expect, test, type Page } from '@playwright/test';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const CATEGORY_COUNT = 30;

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const watchWidth = (page: Page) =>
  page.evaluate(() => {
    const widths = new Set<number>();
    Object.assign(globalThis, { widths });
    const look = () => {
      widths.add(document.querySelector('header')?.getBoundingClientRect().width ?? 0);
      requestAnimationFrame(look);
    };
    look();
  });

const widthsSeen = (page: Page) =>
  page.evaluate(() => [...(Reflect.get(globalThis, 'widths') as Set<number>)]);

test('keeps a page with a scrollbar still while a panel slides in and out', async ({
  browser,
  playwright,
}) => {
  const api = await Api.fresh(playwright);
  await api.categories({
    Everyday: Array.from({ length: CATEGORY_COUNT }, (_item, index) => `Category ${String(index)}`),
  });
  const { page } = await signedIn({ browser, api });
  await page.goto('/budget');
  const open = page.getByRole('button', { name: 'Target for Category 0' });
  await expect(open).toBeVisible();
  const { scrollHeight, clientWidth } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
  }));
  const { width, height } = required(page.viewportSize());
  expect(scrollHeight).toBeGreaterThan(height);
  expect(clientWidth).toBeLessThan(width);
  await watchWidth(page);
  await open.click();
  const panel = page.getByRole('dialog');
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toHaveCount(0);
  expect(await widthsSeen(page)).toEqual([clientWidth]);
  await page.context().close();
  await api.dispose();
});
