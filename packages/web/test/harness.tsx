import type { PendingTransaction, Transaction } from '@budget/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AppRoutes, Providers } from '../src/App.tsx';
import { tokenStore } from '../src/api.ts';

export interface ApiRequest {
  method: string;
  path: string;
  query: URLSearchParams;
  body: any;
  headers: Headers;
}

type Reply = unknown | { status: number; body: unknown };
type Handler = Reply | ((request: ApiRequest) => Reply | Promise<Reply>);

/** A tiny fake of the API: maps "METHOD /path" to a reply, and records every request. */
export function mockApi(routes: Record<string, Handler>) {
  const requests: ApiRequest[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const request: ApiRequest = {
      method,
      path: url.pathname,
      query: url.searchParams,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      headers: new Headers(init?.headers),
    };
    requests.push(request);
    const handler = routes[`${method} ${url.pathname}`];
    if (handler === undefined) {
      return new Response(JSON.stringify({ error: `No mock for ${method} ${url.pathname}` }), { status: 404 });
    }
    const reply = typeof handler === 'function' ? await (handler as (request: ApiRequest) => Reply)(request) : handler;
    const { status, body } =
      reply && typeof reply === 'object' && 'status' in reply && 'body' in reply
        ? (reply as { status: number; body: unknown })
        : { status: 200, body: reply };
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, requests, sent: (method: string, path: string) => requests.filter((r) => r.method === method && r.path === path) };
}

export function renderApp(path = '/', { signedIn = true } = {}) {
  if (signedIn) tokenStore.set('test-token');
  const user = userEvent.setup();
  const result = render(
    <Providers env="test">
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </Providers>,
  );
  return { user, ...result };
}

export const emptyBudget = (month: string) => ({
  month,
  readyToAssign: 0,
  income: 0,
  assigned: 0,
  activity: 0,
  available: 0,
  overspentLastMonth: 0,
  uncategorised: 0,
  groups: [],
});

export const account = (overrides: Record<string, unknown> = {}) => ({
  id: 'acc-1',
  name: 'Current',
  type: 'current',
  onBudget: true,
  closed: false,
  hidden: false,
  currency: 'GBP',
  balance: 10000,
  bankBalance: null,
  lastSyncedAt: null,
  bank: null,
  pot: null,
  ...overrides,
});

/** A transaction, as the API returns it. */
export const transaction = (overrides: Partial<Transaction> = {}): Transaction => ({
  id: 't1',
  accountId: 'acc-1',
  date: '2026-12-03',
  amount: -450,
  payee: 'Cafe',
  memo: '',
  memoByHand: false,
  note: '',
  tags: [],
  categoryId: null,
  categoryByHand: false,
  source: 'bank',
  recurringId: null,
  splits: [],
  transferAccountId: null,
  awaitingBank: false,
  ...overrides,
});

/** A card payment the bank hasn't settled yet, as the API returns it. */
export const pendingPayment = (overrides: Partial<PendingTransaction> = {}): PendingTransaction => ({
  accountId: 'acc-1',
  importId: 'p1',
  date: '2026-12-13',
  amount: -450,
  payee: 'Card shop',
  memo: '',
  categoryId: null,
  transferAccountId: null,
  chosen: false,
  recurringId: null,
  ...overrides,
});

/** The option of an open Ant Design select with this text. */
export function findOption(option: string) {
  return waitFor(() => {
    const found = screen.queryAllByTitle(option, { exact: true }).filter((element) => element.classList.contains('ant-select-item-option'));
    if (found.length === 0) throw new Error(`No option “${option}” is open`);
    return found[found.length - 1] as HTMLElement;
  });
}

/** Picks an option from an Ant Design select. */
export async function choose(user: UserEvent, container: HTMLElement, label: string, option: string) {
  await user.click(within(container).getByLabelText(label, { selector: 'input' }));
  await user.click(await findOption(option));
}

/** A page of transactions, as the API returns them. */
export const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });

/** The placeholder an Ant Design select shows, given its search input. */
export const placeholderOf = (input: HTMLElement) => input.closest('.ant-select')?.querySelector('.ant-select-placeholder')?.textContent;

/**
 * Closes the open dialog with its close button. In jsdom, without animations,
 * Escape doesn't reach a dialog opened from a dropdown menu, though it does in a browser.
 */
export async function closeDialog(user: UserEvent) {
  const dialogs = screen.getAllByRole('dialog');
  await user.click(within(dialogs[dialogs.length - 1] as HTMLElement).getByRole('button', { name: 'Close' }));
}

/** Empties an Ant Design select with its clear button, given its search input. */
export async function clearSelect(user: UserEvent, input: HTMLElement) {
  await user.click(input.closest('.ant-select')?.querySelector('.ant-select-clear') as HTMLElement);
}

/** Moves an item of a sortable list a place with the arrow keys on its drag handle. */
export async function moveItem(user: UserEvent, name: string, direction: 'up' | 'down') {
  (await screen.findByRole('button', { name: `Move ${name}` })).focus();
  await user.keyboard(direction === 'up' ? '{ArrowUp}' : '{ArrowDown}');
}

/** Makes the screen as narrow as a phone's, until `vi.unstubAllGlobals()`. */
export function onPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}
