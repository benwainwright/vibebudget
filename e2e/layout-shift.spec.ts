import { devices, expect, test, type Page, type Request, type Route } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

const SMALLEST_COUNTED = 0.0005;
const SLOWEST_ANSWER_MS = 600;
const QUIET_MS = 700;
const PAGES = [
  { path: '/', title: 'Home' },
  { path: '/transactions', title: 'Current' },
  { path: '/settings/accounts', title: 'Accounts' },
  { path: '/settings/rules', title: 'Rules' },
];

interface Shift extends PerformanceEntry {
  readonly value: number;
  readonly sources: readonly { readonly node: Node | null; readonly previousRect: DOMRect; readonly currentRect: DOMRect }[];
}

const watchForShifts = (smallest: number) => {
  const shifts: string[] = [];
  Object.assign(globalThis, { shifts });
  new PerformanceObserver((list) => {
    for (const { value, sources } of list.getEntries() as Shift[]) {
      const moved = sources.map(
        ({ node, previousRect, currentRect }) =>
          `“${(node?.textContent ?? '').slice(0, 40)}” from ${String(previousRect.x)},${String(previousRect.y)} to ${String(currentRect.x)},${String(currentRect.y)}`,
      );
      shifts.push(...(value > smallest ? [`${value.toFixed(4)}: ${moved.join('; ')}`] : []));
    }
  }).observe({ type: 'layout-shift', buffered: true });
};

const shifted = (page: Page) => page.evaluate(() => Reflect.get(globalThis, 'shifts') as string[]);

const forgetAnswers = (page: Page) =>
  page.evaluate(() => {
    localStorage.removeItem('budget.cache');
  });

async function answerSlowly(page: Page) {
  const waiting = { count: 0, since: Date.now() };
  const change = (by: number) => {
    waiting.count += by;
    waiting.since = Date.now();
  };
  await page.route('**/api/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const delay = (pathname.length * 137) % SLOWEST_ANSWER_MS;
    change(1);
    await new Promise((resolve) => {
      setTimeout(resolve, delay);
    });
    await route.continue();
  });
  const answered = (request: Request) => {
    if (request.url().includes('/api/')) {
      change(-1);
    }
  };
  page.on('requestfinished', answered);
  page.on('requestfailed', answered);
  return () => waiting.count <= 0 && Date.now() - waiting.since > QUIET_MS;
}

const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];

for (const { screen, options } of [
  { screen: 'computer', options: {} },
  { screen: 'phone', options: { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } },
]) {
  test.describe(`on a ${screen}`, () => {
    test.describe.configure({ timeout: 60_000 });

    const prepared = prepare(async ({ browser, playwright }) => {
      const api = await Api.fresh(playwright);
      const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
      const ids = await api.categories({ Everyday: ['Groceries', 'Fun'], Bills: ['Rent'] });
      await api.assign({ categoryId: ids['Groceries'] as string, amount: 50 });
      await api.transaction({ accountId: current, payee: 'Bakery', amount: -4 });
      await api.transaction({ accountId: current, payee: 'Cinema', amount: -12, fields: { categoryId: ids['Fun'] } });
      const app = await signedIn({ browser, api, options });
      await app.page.addInitScript(watchForShifts, SMALLEST_COUNTED);
      return { api, app, isQuiet: await answerSlowly(app.page) };
    });

    for (const { path, title } of PAGES) {
      test(`keeps ${path} still while it loads`, async () => {
        const { app, isQuiet } = prepared();
        const loaded = async () => {
          await expect(app.page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible();
          await expect.poll(isQuiet, { intervals: [100] }).toBe(true);
        };
        await app.page.goto(path);
        await loaded();
        await forgetAnswers(app.page);
        await app.page.reload();
        await loaded();
        expect(await shifted(app.page)).toEqual([]);
      });
    }
  });
}

test('keeps settings still when the admin’s section arrives, however wide the window', async ({ browser, playwright }) => {
  const { page } = await signedIn({ browser, api: await Api.fresh(playwright) });
  const held: Route[] = [];
  await page.route('**/api/me', (route) => {
    held.push(route);
  });
  await page.goto('/settings/rules');
  const heading = page.getByRole('heading', { name: 'Rules', exact: true });
  await expect(heading).toBeVisible();
  const heights = async () => {
    const found: (number | undefined)[] = [];
    for (let width = 1000; width <= 1600; width += 40) {
      await page.setViewportSize({ width, height: 800 });
      const box = await heading.boundingBox();
      found.push(box?.y);
    }
    return found;
  };
  const users = page.getByRole('link', { name: 'Users' });
  await expect(users).toHaveCount(0);
  const before = await heights();
  await Promise.all(held.map((route) => route.continue()));
  await expect(users).toBeVisible();
  expect(await heights()).toEqual(before);
});

const listNames = (kind: string) => Array.from({ length: 9 }, (_unused, index) => `${kind} ${String(index + 1)}`);

test('draws every category group on a tall screen at once', async ({ browser, playwright }) => {
  test.setTimeout(60_000);
  const api = await Api.fresh(playwright);
  await api.categories({ Bills: listNames('Bill'), Everyday: listNames('Shop'), Savings: listNames('Pot') });
  const { page } = await signedIn({ browser, api, options: { viewport: { width: 1280, height: 1600 } } });
  await page.addInitScript(() => {
    const drawn = new Set<number>();
    Object.assign(globalThis, { drawn });
    const look = () => {
      drawn.add(document.querySelectorAll('table[aria-label="Budget"] > tbody').length);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto('/budget');
  await expect(page.getByRole('row', { name: /Pot 9/ })).toBeVisible();
  const counts = await page.evaluate(() => [...(Reflect.get(globalThis, 'drawn') as Set<number>)]);
  expect(counts.filter((count) => count > 0)).toEqual([3]);
});
