import type { AppType } from '@budget/api';
import { CACHE_VERSION_PARAM, isBrowserCached } from '@budget/core';
import { hc, type ClientResponse, type parseResponse } from 'hono/client';

const TOKEN_KEY = 'budget.token';

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Fired when the API says the session has expired, so the app can show the sign-in page. */
export const SIGNED_OUT_EVENT = 'budget:signed-out';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** A machine-readable reason, e.g. approval_pending or reconnect_required. */
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const CACHE_VERSION_KEY = 'budget.cacheVersion';

/** Counts the changes this browser has made, so what it kept from before one isn't used after it. */
const cacheVersion = () => localStorage.getItem(CACHE_VERSION_KEY) ?? '0';
const changed = () => localStorage.setItem(CACHE_VERSION_KEY, String(Number(cacheVersion()) + 1));

/** Notes a change made away from this browser, such as auto budget run when income came in, so kept data isn't used. */
export const changedElsewhere = changed;

/**
 * The browser keeps the home page's data for a few minutes. Asking for it
 * with the number of changes made so far means that after a change it is
 * fetched afresh, while nothing has changed it comes from the browser.
 * The build's id goes in too: a new version of the app may expect data of a
 * new shape, so it never gets what the browser kept for an older one.
 */
function withCacheVersion(input: RequestInfo | URL): RequestInfo | URL {
  const url = new URL(String(input), window.location.origin);
  if (!isBrowserCached(url.pathname)) return input;
  url.searchParams.set(CACHE_VERSION_PARAM, `${__BUILD_ID__}.${cacheVersion()}`);
  return url;
}

/**
 * Fully typed API client: request and response types come straight from the
 * Hono routes in @budget/api, so the frontend and backend can't drift apart.
 */
export const client = hc<AppType>(window.location.origin, {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const token = tokenStore.get();
    if (token) headers.set('authorization', `Bearer ${token}`);
    const reading = [undefined, 'GET', 'get'].includes(init?.method);
    const response = await fetch(reading ? withCacheVersion(input) : input, { ...init, headers });
    // Even a change that fails can change something: a failed sync records that the bank needs reconnecting.
    if (!reading) changed();
    if (response.status === 401 && token) {
      tokenStore.clear();
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    }
    return response;
  },
}).api;

type Success<T extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<T>>>;

/** Awaits an API call, returning its typed body or throwing an ApiError with a readable message. */
export async function unwrap<T extends ClientResponse<unknown>>(request: Promise<T>): Promise<Success<T>> {
  const response = await request;
  const body = (await response.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
  if (!response.ok) {
    const message = typeof body.error === 'string' ? body.error : 'That didn’t work. Please check what you entered and try again.';
    throw new ApiError(response.status, message, typeof body.code === 'string' ? body.code : undefined);
  }
  return body as Success<T>;
}
