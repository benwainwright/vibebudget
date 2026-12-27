import AxeBuilder from '@axe-core/playwright';
import { required } from '@budget/core';
import {
  devices,
  expect,
  type BrowserContextOptions,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test';
import { Component } from './pages/component.ts';
import { signedIn } from './signed-in.ts';
import { Api, TODAY } from './support.ts';

const STANDARDS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const OUTSIDE_LANDMARKS = 'region';

const { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } = devices['iPhone 13'];

export const SCREENS: { screen: string; options: BrowserContextOptions }[] = [
  { screen: 'computer', options: {} },
  { screen: 'phone', options: { isMobile, hasTouch, viewport, deviceScaleFactor, userAgent } },
];

async function fill(api: Api) {
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  const { id: savings } = await api.account({ name: 'Savings' });
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun'], Bills: ['Rent'] });
  const groceries = required(ids['Groceries']);
  await api.assign({ categoryId: groceries, amount: 50 });
  await api.target({ categoryId: groceries, amount: 80 });
  await api.schedule({ name: 'Rent', categoryId: ids['Rent'], amount: -70_000, anchorDate: TODAY });
  await api.call({
    method: 'POST',
    path: '/rules',
    data: { name: 'Films', query: 'payee = cinema', categoryId: ids['Fun'] },
  });
  const spend = (payee: string, fields: Record<string, unknown> = {}) =>
    api.transaction({ accountId: current, payee, amount: -4, fields });
  await spend('Bakery', { categoryId: groceries });
  await spend('Cinema', { categoryId: ids['Fun'], tags: ['treat'], note: 'With Sam' });
  await spend('Mystery');
  await spend('', { categoryId: 'transfer', transferAccountId: savings });
}

export async function budgetOn({
  options,
  browser,
  playwright,
}: { options: BrowserContextOptions } & Pick<PlaywrightWorkerArgs, 'browser' | 'playwright'>) {
  const api = await Api.fresh(playwright);
  await fill(api);
  const app = await signedIn({ browser, api, options: { reducedMotion: 'reduce', ...options } });
  await app.home.goto();
  await expect(app.home.recentOne('Cinema')).toBeVisible();
  return { api, app };
}

export async function problemsOn(page: Page, { hasMenuOpen = false } = {}): Promise<string[]> {
  await expect(page.locator('.ant-spin-spinning, .ant-skeleton')).toHaveCount(0);
  await new Component(page).settled();
  const axe = new AxeBuilder({ page }).withTags(STANDARDS);
  const { violations } = await (hasMenuOpen ? axe.disableRules(OUTSIDE_LANDMARKS) : axe).analyze();
  return violations.flatMap(({ id, help, nodes }) =>
    nodes.map(({ html, any, all, none }) =>
      [`${id}: ${help}`, html, ...[...any, ...all, ...none].map(({ message }) => message)].join(
        '\n',
      ),
    ),
  );
}
