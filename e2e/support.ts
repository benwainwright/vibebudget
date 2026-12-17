import {
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContextOptions,
  type Locator,
  type Page,
  type PlaywrightWorkerArgs,
} from '@playwright/test';
import { API_URL, E2E_PASSWORD, MOCK_BANK_URL } from '../playwright.config.ts';

/** This month, as the app and the mock bank see it. */
export const MONTH = new Date().toISOString().slice(0, 7);
export const TODAY = new Date().toISOString().slice(0, 10);
/** Pence, as the API takes them. */
export const pounds = (amount: number) => Math.round(amount * 100);

type Provider = 'enablebanking' | 'gocardless' | 'monzo';

/**
 * Talks to the API directly, to set up what a test needs without clicking
 * through it. Each test file starts from an empty app and fresh mock banks,
 * so files can run in any order, and on different machines.
 */
export class Api {
  private constructor(
    readonly request: APIRequestContext,
    readonly token: string,
  ) {}

  /** Empties the app and puts the mock banks back as they started. */
  static async fresh(playwright: PlaywrightWorkerArgs['playwright']): Promise<Api> {
    const request = await playwright.request.newContext();
    expect((await request.post(`${MOCK_BANK_URL}/mock/reset`)).ok()).toBe(true);
    const login = await request.post(`${API_URL}/auth/login`, { data: { password: E2E_PASSWORD } });
    expect(login.ok()).toBe(true);
    const api = new Api(request, ((await login.json()) as { token: string }).token);
    await api.call('POST', '/import', { format: 'budget-export', version: 1, exportedAt: new Date().toISOString(), tables: {} });
    return api;
  }

  async call<T = Record<string, unknown>>(method: string, path: string, data?: unknown): Promise<T> {
    const response = await this.request.fetch(`${API_URL}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.token}` },
      data,
    });
    if (!response.ok()) throw new Error(`${method} ${path}: ${response.status()} ${await response.text()}`);
    return (await response.json()) as T;
  }

  async group(name: string) {
    return this.call<{ id: string }>('POST', '/groups', { name });
  }

  /** A group with categories in it, by name. Returns each category's id by name. */
  async categories(groups: Record<string, string[]>): Promise<Record<string, string>> {
    const ids: Record<string, string> = {};
    for (const [group, names] of Object.entries(groups)) {
      const { id } = await this.group(group);
      for (const name of names) ids[name] = (await this.call<{ id: string }>('POST', '/categories', { groupId: id, name })).id;
    }
    return ids;
  }

  async assign(categoryId: string, amount: number, month = MONTH) {
    await this.call('PUT', `/budget/${month}/categories/${categoryId}`, { amount: pounds(amount) });
  }

  async target(categoryId: string, amount: number, extra: Record<string, unknown> = {}, month = MONTH) {
    await this.call('PUT', `/budget/${month}/categories/${categoryId}/target`, { amount: pounds(amount), ...extra });
  }

  async account(name: string, startingBalance = 0, fields: Record<string, unknown> = {}) {
    return this.call<{ id: string }>('POST', '/accounts', { name, type: 'current', startingBalance: pounds(startingBalance), ...fields });
  }

  async transaction(accountId: string, payee: string, amount: number, fields: Record<string, unknown> = {}) {
    return this.call<{ id: string }>('POST', '/transactions', { accountId, payee, amount: pounds(amount), date: TODAY, ...fields });
  }

  async schedule(fields: Record<string, unknown>) {
    return this.call<{ id: string }>('POST', '/recurring', { frequency: 'monthly', categoryId: null, conditions: [], ...fields });
  }

  /** Links a mock bank the way the app does, and returns the new accounts' ids. */
  async linkBank(provider: Provider): Promise<string[]> {
    const [institution] = await this.call<{ id: string }[]>('GET', `/bank/institutions?country=GB&provider=${provider}`);
    const { link } = await this.call<{ link: string }>('POST', '/bank/links', {
      institutionId: institution?.id,
      redirectOrigin: 'http://localhost',
      provider,
    });
    const approved = await this.request.get(link, { maxRedirects: 0 });
    const back = new URL(approved.headers().location as string);
    const id = back.searchParams.get('ref') ?? back.searchParams.get('state');
    const code = back.searchParams.get('code') ?? undefined;
    const complete = () =>
      this.request.post(`${API_URL}/bank/links/${id}/complete`, { headers: { authorization: `Bearer ${this.token}` }, data: { code } });
    let done = await complete();
    // Monzo first wants access approved in its app; the mock approves it once asked.
    if (done.status() === 409) done = await complete();
    expect(done.ok()).toBe(true);
    return ((await done.json()) as { accountIds: string[] }).accountIds;
  }

  /** Has the mock bank send a new transaction, which the next sync brings in. Dated today unless told otherwise. */
  async bankSends(provider: Provider, amount: string, name: string, date = TODAY) {
    const path = provider === 'gocardless' ? '' : `/${provider}`;
    const sent = await this.request.post(`${MOCK_BANK_URL}${path}/mock/transactions`, { data: { amount, name, date } });
    expect(sent.ok()).toBe(true);
  }

  async sync(accountId: string) {
    return this.call<{ imported: number }>('POST', `/accounts/${accountId}/sync`);
  }

  async dispose() {
    await this.request.dispose();
  }
}

/** A page signed in as the test user, without going through the sign-in page. */
export async function signedIn(browser: Browser, api: Api, options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext(options);
  await context.addInitScript((token) => {
    if (!sessionStorage.getItem('e2e.started')) {
      sessionStorage.setItem('e2e.started', '1');
      localStorage.setItem('budget.token', token);
    }
  }, api.token);
  return context.newPage();
}

/** An option in the open select's list: one named exactly, or one whose name starts with a pattern. */
export const option = (page: Page, name: string | RegExp) =>
  typeof name === 'string'
    ? page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${name}"]`)
    : page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: name });

/** Waits for opening dialogs and other animations to finish. */
export const settled = (page: Page) =>
  // Spinners and loading shimmer go round forever, so only ones that end count.
  page.waitForFunction('document.getAnimations().every((animation) => animation.effect?.getComputedTiming().iterations === Infinity)');

/** Picks an option from a select. */
export async function pick(page: Page, within: Locator | Page, label: string, name: string | RegExp) {
  // A dialog takes focus once it has finished opening, which would close a list opened before then.
  await settled(page);
  await within.getByLabel(label, { exact: true }).click();
  await option(page, name).click();
}

/** The notice the app shows after something works. */
export const notice = (page: Page, text: string | RegExp) => page.locator('.ant-message, .ant-notification').getByText(text);

/** Goes to a page from the sidebar. */
export const navigate = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click();
