import { render, screen, within } from '@testing-library/react';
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
  ...overrides,
});

/** Picks an option from a Mantine select. */
export async function choose(user: UserEvent, container: HTMLElement, label: string, option: string) {
  await user.click(within(container).getByLabelText(label, { selector: 'input' }));
  await user.click(await screen.findByRole('option', { name: option }));
}


/** A page of transactions, as the API returns them. */
export const page = (items: unknown[], nextCursor: string | null = null) => ({ items, nextCursor });
