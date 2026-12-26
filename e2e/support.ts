import { hasText, required } from '@budget/core';
import { expect, type APIRequestContext, type APIResponse, type PlaywrightWorkerArgs } from '@playwright/test';
import { webhookSecret } from '#packages/api/src/auth.ts';
import { API_URL, E2E_AUTH_SECRET, E2E_CRON_SECRET, E2E_PASSWORD, MOCK_BANK_URL } from './environment.ts';

export const MONTH = new Date().toISOString().slice(0, 7);
export const TODAY = new Date().toISOString().slice(0, 10);
export const pounds = (amount: number) => Math.round(amount * 100);

interface BankPayment {
  amount: string;
  name: string;
  date?: string | null;
  potId?: string;
  listMove?: boolean;
}

export interface ListedTransaction {
  id: string;
  accountId: string;
  date: string;
  amount: number;
  payee: string;
  memo: string;
  source: string;
  categoryId: string | null;
  recurringId: string | null;
  transferAccountId: string | null;
  awaitingBank: boolean;
  pendingImportId?: string;
  splits: { categoryId: string; amount: number }[];
}

type MonzoPayment = Record<string, unknown> & { settled: string };

export class Api {
  private constructor(
    public readonly request: APIRequestContext,
    public readonly token: string,
  ) {}

  public static async fresh(playwright: PlaywrightWorkerArgs['playwright']): Promise<Api> {
    const request = await playwright.request.newContext();
    const reset = await request.post(`${MOCK_BANK_URL}/mock/reset`);
    expect(reset.ok()).toBe(true);
    const login = await request.post(`${API_URL}/auth/login`, { data: { password: E2E_PASSWORD } });
    expect(login.ok()).toBe(true);
    const api = new Api(request, ((await login.json()) as { token: string }).token);
    await api.call({
      method: 'POST',
      path: '/import',
      data: { format: 'budget-export', version: 1, exportedAt: new Date().toISOString(), tables: {} },
    });
    return api;
  }

  public async call<T = Record<string, unknown>>({ method, path, data }: { method: string; path: string; data?: unknown }): Promise<T> {
    const response = await this.request.fetch(`${API_URL}${path}`, {
      method,
      headers: { authorization: `Bearer ${this.token}` },
      data,
    });
    if (!response.ok()) {
      throw new Error(`${method} ${path}: ${String(response.status())} ${await response.text()}`);
    }
    return (await response.json()) as T;
  }

  public async group(name: string) {
    return this.call<{ id: string }>({ method: 'POST', path: '/groups', data: { name } });
  }

  public async categories(groups: Record<string, string[]>): Promise<Record<string, string>> {
    const ids = new Map<string, string>();
    for (const [group, names] of Object.entries(groups)) {
      const { id: groupId } = await this.group(group);
      for (const name of names) {
        const { id } = await this.call<{ id: string }>({ method: 'POST', path: '/categories', data: { groupId, name } });
        ids.set(name, id);
      }
    }
    return Object.fromEntries(ids);
  }

  public async assign({ categoryId, amount, month = MONTH }: { categoryId: string; amount: number; month?: string }) {
    await this.call({ method: 'PUT', path: `/budget/${month}/categories/${categoryId}`, data: { amount: pounds(amount) } });
  }

  public async target({
    categoryId,
    amount,
    extra = {},
    month = MONTH,
  }: {
    categoryId: string;
    amount: number;
    extra?: Record<string, unknown>;
    month?: string;
  }) {
    await this.call({
      method: 'PUT',
      path: `/budget/${month}/categories/${categoryId}/target`,
      data: { amount: pounds(amount), ...extra },
    });
  }

  public async account({
    name,
    startingBalance = 0,
    fields = {},
  }: {
    name: string;
    startingBalance?: number;
    fields?: Record<string, unknown>;
  }) {
    return this.call<{ id: string }>({
      method: 'POST',
      path: '/accounts',
      data: { name, type: 'current', startingBalance: pounds(startingBalance), ...fields },
    });
  }

  public async transaction({
    accountId,
    payee,
    amount,
    fields = {},
  }: {
    accountId: string;
    payee: string;
    amount: number;
    fields?: Record<string, unknown>;
  }) {
    return this.call<{ id: string }>({
      method: 'POST',
      path: '/transactions',
      data: { accountId, payee, amount: pounds(amount), date: TODAY, ...fields },
    });
  }

  public async transactions({ search, ...query }: { search?: string } & Partial<Record<string, string>>): Promise<ListedTransaction[]> {
    const { items } = await this.call<{ items: ListedTransaction[] }>({
      method: 'GET',
      path: `/transactions?${new URLSearchParams(Object.entries({ ['q']: search, ...query }).filter((entry): entry is [string, string] => entry[1] !== undefined)).toString()}`,
    });
    return items;
  }

  public async accountNamed(name: string): Promise<string> {
    const accounts = await this.call<{ id: string; name: string }[]>({ method: 'GET', path: '/accounts' });
    return required(accounts.find((account) => account.name === name)).id;
  }

  public async refusal({ method, path, data }: { method: string; path: string; data?: unknown }): Promise<string> {
    const response = await this.request.fetch(`${API_URL}${path}`, { method, headers: { authorization: `Bearer ${this.token}` }, data });
    expect(response.ok()).toBe(false);
    return ((await response.json()) as { error: string }).error;
  }

  public async schedule(fields: Record<string, unknown>) {
    return this.call<{ id: string }>({
      method: 'POST',
      path: '/recurring',
      data: { frequency: 'monthly', categoryId: null, query: 'payee = nothing', ...fields },
    });
  }

  public async linkMonzo(): Promise<string[]> {
    const { link } = await this.call<{ link: string }>({
      method: 'POST',
      path: '/bank/links',
      data: { redirectOrigin: 'http://localhost' },
    });
    const approved = await this.request.get(link, { maxRedirects: 0 });
    const back = new URL(approved.headers()['location'] as string);
    const id = back.searchParams.get('state');
    const code = back.searchParams.get('code') ?? undefined;
    const complete = () =>
      this.request.post(`${API_URL}/bank/links/${String(id)}/complete`, {
        headers: { authorization: `Bearer ${this.token}` },
        data: { code },
      });
    let done = await complete();
    if (done.status() === 409) {
      done = await complete();
    }
    expect(done.ok()).toBe(true);
    return ((await done.json()) as { accountIds: string[] }).accountIds;
  }

  public async bankSends({ amount, name, date = TODAY, ...options }: BankPayment) {
    await this.mockMonzo('transactions', { amount, name, ...(hasText(date) && { date }), ...options });
  }

  public async monzoPayment({
    amount,
    name,
    options = {},
  }: {
    amount: string;
    name: string;
    options?: { pending?: boolean; potId?: string };
  }): Promise<MonzoPayment> {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/transactions`, {
      data: { amount, name, date: TODAY, ...options },
    });
    expect(response.ok()).toBe(true);
    const { transaction } = (await response.json()) as { transaction: MonzoPayment };
    await this.monzoTells('transaction.created', transaction);
    return transaction;
  }

  public async payFromPot({ potId, amount, name, pending = false }: { potId: string; amount: string; name: string; pending?: boolean }) {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/pots/${potId}/payments`, {
      data: { amount, name, pending, created: new Date().toISOString() },
    });
    expect(response.ok()).toBe(true);
  }

  public async monzoSettles(payment: MonzoPayment) {
    await this.settlePending();
    await this.monzoTells('transaction.updated', { ...payment, settled: new Date().toISOString() });
  }

  public async monzoTells(type: string, data: MonzoPayment) {
    const response = await this.request.post(`${API_URL}/webhooks/monzo/${webhookSecret(E2E_AUTH_SECRET)}`, { data: { type, data } });
    expect(response.ok()).toBe(true);
  }

  public async payeeTags(payee: string, tags: string[]) {
    return this.call({ method: 'PUT', path: '/payees/tags', data: { payee, tags } });
  }

  public async bankSendsPending(amount: string, name: string) {
    await this.mockMonzo('transactions', { amount, name, date: TODAY, pending: true });
  }

  public async settlePending() {
    await this.mockMonzo('settle');
  }

  public async expireAccess() {
    await this.mockMonzo('expire');
  }

  public async wearOutAccess() {
    await this.mockMonzo('wear-out');
  }

  public async sync(accountId: string) {
    return this.call<{ imported: number }>({ method: 'POST', path: `/accounts/${accountId}/sync` });
  }

  public async schedulerCalls(job: 'sync' | 'quick-sync' | 'midnight', secret = E2E_CRON_SECRET): Promise<APIResponse> {
    return this.request.get(`${API_URL}/cron/${job}`, { headers: { authorization: `Bearer ${secret}` } });
  }

  public async dispose() {
    await this.request.dispose();
  }

  private async mockMonzo(action: string, data?: unknown) {
    const response = await this.request.post(`${MOCK_BANK_URL}/monzo/mock/${action}`, { data });
    expect(response.ok()).toBe(true);
  }
}
