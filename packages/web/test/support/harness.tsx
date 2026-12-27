import type { PendingTransaction, Transaction } from '@budget/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, vi } from 'vitest';
import { tokenStore } from '#src/api/token-store.ts';
import { AppRoutes } from '#src/app/AppRoutes/AppRoutes.tsx';
import { Providers } from '#src/app/Providers/Providers.tsx';

export interface ApiRequest<Body = any> {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Body;
  headers: Headers;
}

const hasStatus = (reply: unknown): reply is { status: number; body: unknown } =>
  typeof reply === 'object' && reply !== null && 'status' in reply && 'body' in reply;

type Handler = (request: ApiRequest) => unknown;

const replyFrom = (handler: unknown, request: ApiRequest) => (typeof handler === 'function' ? (handler as Handler)(request) : handler);

const budgetsFrom =
  (routes: Record<string, unknown>): Handler =>
  async (request) => {
    const paths = request.query.getAll('months').flatMap((months) => months.split(',').map((month) => `/api/budget/${month}`));
    const mocked = paths.filter((path) => routes[`GET ${path}`] !== undefined);
    const replies = await Promise.all(mocked.map((path) => replyFrom(routes[`GET ${path}`], { ...request, path })));
    return replies.filter((reply) => !hasStatus(reply));
  };

export function mockApi(mocked: Record<string, unknown>) {
  const routes: Record<string, unknown> = { 'GET /api/budgets': budgetsFrom(mocked), ...mocked };
  const requests: ApiRequest[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const request: ApiRequest = {
      method,
      path: url.pathname,
      query: url.searchParams,
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      headers: new Headers(init?.headers),
    };
    requests.push(request);
    const handler = routes[`${method} ${url.pathname}`];
    if (handler === undefined) {
      return Response.json({ error: `No mock for ${method} ${url.pathname}` }, { status: 404 });
    }
    const reply = await replyFrom(handler, request);
    const { status, body } = hasStatus(reply) ? reply : { status: 200, body: reply };
    return Response.json(body, { status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  const sent = (method: string, path: string) => requests.filter((request) => request.method === method && request.path === path);
  return {
    fetch,
    requests,
    sent,
    bodies: (method: string, path: string) => sent(method, path).map(({ body }) => body as unknown),
  };
}

export function renderApp(path: string, { signedIn = true } = {}) {
  if (signedIn) {
    tokenStore.set('test-token');
  }
  const user = userEvent.setup({ delay: null });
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
  balance: 10_000,
  bankBalance: null,
  lastSyncedAt: null,
  bank: null,
  pot: null,
  ...overrides,
});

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

export function findOption(option: string) {
  return waitFor(() => {
    const found = screen.queryAllByTitle(option, { exact: true }).filter((element) => element.classList.contains('ant-select-item-option'));
    if (found.length === 0) {
      throw new Error(`No option “${option}” is open`);
    }
    return found.at(-1) as HTMLElement;
  });
}

export async function choose({
  user,
  container,
  label,
  option,
}: {
  user: UserEvent;
  container: HTMLElement;
  label: string;
  option: string;
}) {
  await user.click(within(container).getByLabelText(label, { selector: 'input' }));
  await user.click(await findOption(option));
}

export async function openMenu(user: UserEvent, payee: string) {
  const row = await screen.findByTestId(`transaction-${payee}`);
  await user.pointer({ keys: '[MouseRight]', target: row });
}

export async function openListOptions(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: 'List options' }));
}

export const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });

export const placeholderOf = (input: HTMLElement) => input.closest('.ant-select')?.querySelector('.ant-select-placeholder')?.textContent;

export async function closeDialog(user: UserEvent) {
  const dialogs = screen.getAllByRole('dialog');
  await user.click(within(dialogs.at(-1) as HTMLElement).getByRole('button', { name: 'Close' }));
}

export async function clearSelect(user: UserEvent, input: HTMLElement) {
  await user.click(input.closest('.ant-select')?.querySelector('.ant-select-clear') as HTMLElement);
}

export async function moveItem({ user, name, direction }: { user: UserEvent; name: string; direction: 'up' | 'down' }) {
  const handle = await screen.findByRole('button', { name: `Move ${name}` });
  handle.focus();
  await user.keyboard(direction === 'up' ? '{ArrowUp}' : '{ArrowDown}');
}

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

interface MoreChoice {
  user: UserEvent;
  name: string;
  item: string | RegExp;
}

export async function openMore({ user, name }: Pick<MoreChoice, 'user' | 'name'>) {
  const opener = await screen.findByRole('button', { name: `More for ${name}` });
  await waitFor(() => {
    expect(opener).toBeEnabled();
  });
  if (getComputedStyle(opener).pointerEvents === 'none') {
    await user.pointer({ keys: '[MouseRight]', target: opener.closest('tr, li, [role="listitem"], [data-testid]') as HTMLElement });
  } else {
    await user.click(opener);
  }
}

export async function chooseMore({ user, name, item }: MoreChoice) {
  await openMore({ user, name });
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

export async function pressOnceReady(user: UserEvent, name: string) {
  const button = await screen.findByRole('button', { name });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  await user.click(button);
}
