import { expect, type APIRequestContext, type PlaywrightWorkerArgs } from '@playwright/test';
import { webhookSecret } from '../packages/api/src/auth.ts';
import { API_URL, E2E_AUTH_SECRET, E2E_PASSWORD, MOCK_BANK_URL } from '../playwright.config.ts';

/** This month, as the app and the mock Monzo see it. */
export const MONTH = new Date().toISOString().slice(0, 7);
export const TODAY = new Date().toISOString().slice(0, 10);
/** Pence, as the API takes them. */
export const pounds = (amount: number) => Math.round(amount * 100);

/** A transaction as Monzo's webhook sends it. */
type MonzoPayment = Record<string, unknown> & { settled: string };

/**
 * Talks to the API directly, to set up what a test needs without clicking
 * through it. Each test file starts from an empty app and a fresh mock Monzo,
 * so files can run in any order, and on different machines.
 */
export class Api {
  private constructor(
    readonly request: APIRequestContext,
    readonly token: string,
  ) {}

  /** Empties the app and puts the mock Monzo back as it started. */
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
    if (!response.ok()) throw new Error(`${method} ${path}: ${String(response.status())} ${await response.text()}`);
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
    return this.call<{ id: string }>('POST', '/recurring', { frequency: 'monthly', categoryId: null, query: 'payee = nothing', ...fields });
  }

  /** Links the mock Monzo account the way the app does, and returns the new accounts' ids. */
  async linkMonzo(): Promise<string[]> {
    const { link } = await this.call<{ link: string }>('POST', '/bank/links', { redirectOrigin: 'http://localhost' });
    const approved = await this.request.get(link, { maxRedirects: 0 });
    const back = new URL(approved.headers().location as string);
    const id = back.searchParams.get('state');
    const code = back.searchParams.get('code') ?? undefined;
    const complete = () =>
      this.request.post(`${API_URL}/bank/links/${String(id)}/complete`, {
        headers: { authorization: `Bearer ${this.token}` },
        data: { code },
      });
    let done = await complete();
    // Monzo first wants access approved in its app; the mock approves it once asked.
    if (done.status() === 409) done = await complete();
    expect(done.ok()).toBe(true);
    return ((await done.json()) as { accountIds: string[] }).accountIds;
  }

  /**
   * Has the mock Monzo send a new transaction, which the next sync brings in.
   * Dated today unless told otherwise, or the mock Monzo's own date with null.
   */
  async bankSends(amount: string, name: string, date: string | null = TODAY) {
    await this.mockMonzo('transactions', { amount, name, ...(date ? { date } : {}) });
  }

  /**
   * Makes a payment on Monzo and has Monzo tell the app at once through its
   * webhook, as it does while you're still at the till: no sync needed.
   */
  async monzoPayment(amount: string, name: string, options: { pending?: boolean; potId?: string } = {}): Promise<MonzoPayment> {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/transactions`, {
      data: { amount, name, date: TODAY, ...options },
    });
    expect(response.ok()).toBe(true);
    const { transaction } = (await response.json()) as { transaction: MonzoPayment };
    await this.monzoTells('transaction.created', transaction);
    return transaction;
  }

  /** Pays by card from a Monzo pot, which Monzo doesn't tell the app about. */
  async payFromPot(potId: string, amount: string, name: string, pending = false) {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/pots/${potId}/payments`, {
      data: { amount, name, pending, created: new Date().toISOString() },
    });
    expect(response.ok()).toBe(true);
  }

  /** Settles a payment Monzo had pending, which it also tells the app at once. */
  async monzoSettles(payment: MonzoPayment) {
    await this.settlePending();
    await this.monzoTells('transaction.updated', { ...payment, settled: new Date().toISOString() });
  }

  /** Has Monzo call the app's webhook. */
  async monzoTells(type: string, data: MonzoPayment) {
    const response = await this.request.post(`${API_URL}/webhooks/monzo/${webhookSecret(E2E_AUTH_SECRET)}`, { data: { type, data } });
    expect(response.ok()).toBe(true);
  }

  /** Gives a payee its tags. */
  async payeeTags(payee: string, tags: string[]) {
    return this.call('PUT', '/payees/tags', { payee, tags });
  }

  /** Has the mock Monzo send a card payment it hasn't settled yet. */
  async bankSendsPending(amount: string, name: string) {
    await this.mockMonzo('transactions', { amount, name, date: TODAY, pending: true });
  }

  /** Has the mock Monzo settle its pending card payments, which the next sync brings in. */
  async settlePending() {
    await this.mockMonzo('settle');
  }

  /** Has the mock Monzo stop sharing data, as the real one does after 90 days. */
  async expireAccess() {
    await this.mockMonzo('expire');
  }

  private async mockMonzo(action: string, data?: unknown) {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/${action}`, { data });
    expect(response.ok()).toBe(true);
  }

  async sync(accountId: string) {
    return this.call<{ imported: number }>('POST', `/accounts/${accountId}/sync`);
  }

  async dispose() {
    await this.request.dispose();
  }
}
