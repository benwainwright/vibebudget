import { requirePresent } from '@budget/core';
import { devices, expect, test, type Locator, type Page } from '@playwright/test';
import { signedIn } from './signed-in.ts';
import { openApp } from './open-app.ts';
import { Api } from './support.ts';

const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];
const PHONE = { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent };

const APP_SCRIPT = /\/(?:src\/main\.tsx|assets\/index-[^/]+\.js)/;

test.describe.configure({ timeout: 60_000 });

async function holdTheApp(page: Page) {
  const waiting: (() => void)[] = [];
  const lettingGo = new Promise<void>((resolve) => {
    waiting.push(resolve);
  });
  await page.route(APP_SCRIPT, async (route) => {
    await lettingGo;
    await route.continue();
  });
  return async () => {
    for (const resolve of waiting) {
      resolve();
    }
    await page.waitForLoadState();
  };
}

async function edgesOf(bar: Locator) {
  const box = requirePresent(await bar.boundingBox());
  return { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
}

for (const { screen, options, second } of [
  { screen: 'computer', options: {}, second: '.ant-layout-sider' },
  { screen: 'phone', options: PHONE, second: 'nav[aria-label="Tabs"]' },
]) {
  test(`shows the bars on a ${screen} before the app has loaded, where they stay`, async ({ browser, playwright }) => {
    const { page } = await signedIn({ browser, api: await Api.fresh(playwright), options });
    const letGo = await holdTheApp(page);
    await page.goto('/', { waitUntil: 'commit' });
    const bars = page.locator('#opening-frame > div');
    await expect(bars).toHaveCount(2);
    const top = await edgesOf(bars.first());
    const other = await edgesOf(bars.last());
    await letGo();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('#opening-frame')).toHaveCount(0);
    const header = await edgesOf(page.locator('.ant-layout-header'));
    expect(header).toEqual({ ...top, right: header.right });
    const drawn = await edgesOf(page.locator(second));
    expect(drawn).toEqual({ ...other, top: drawn.top });
  });
}

test('shows no bars before the sign-in page', async ({ browser }) => {
  const { page } = await openApp(await browser.newContext());
  const letGo = await holdTheApp(page);
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.locator('#opening-frame')).toBeAttached();
  await expect(page.locator('#opening-frame > div')).toHaveCount(0);
  await letGo();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('#opening-frame')).toHaveCount(0);
});
