import { requirePresent } from '@budget/core';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './open-app.ts';
import { Api } from './support.ts';

const CATEGORY_COUNT = 30;
const A_LITTLE = 300;

const withAppWindows = (channel = 'chromium') => channel;

const roomForScrollbar = (page: Page) => page.evaluate(() => innerWidth - document.documentElement.clientWidth);

test('hides the installed app’s scrollbar, and marks the place while scrolling', async ({ playwright, channel, baseURL }) => {
  const api = await Api.fresh(playwright);
  await api.categories({ Everyday: Array.from({ length: CATEGORY_COUNT }, (_item, index) => `Category ${String(index)}`) });
  const context = await playwright.chromium.launchPersistentContext('', {
    channel: withAppWindows(channel),
    baseURL: requirePresent(baseURL),
    args: ['--app=data:text/html,Budget'],
    ignoreDefaultArgs: ['--hide-scrollbars'],
  });
  await context.addInitScript((token) => {
    localStorage.setItem('budget.token', token);
  }, api.token);
  const [appWindow] = context.pages();
  const { page } = await openApp(context, appWindow);
  await page.goto('/budget');
  await expect(page.getByRole('button', { name: 'Target for Category 0' })).toBeVisible();
  expect(await page.evaluate(() => matchMedia('(display-mode: standalone)').matches)).toBe(true);
  expect(await roomForScrollbar(page)).toBe(0);
  await page.mouse.move(A_LITTLE * 2, A_LITTLE);
  await page.mouse.wheel(0, A_LITTLE);
  const mark = page.locator('[data-scroll-mark]');
  await expect(mark).toHaveAttribute('data-scroll-mark', 'shown');
  await expect(mark).toHaveAttribute('data-scroll-mark', 'hidden');
  await expect(mark).toHaveCSS('opacity', '0');
  await context.close();
  await api.dispose();
});
