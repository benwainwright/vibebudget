import type { AppType } from '@budget/api';
import { hc, type ClientResponse, type parseResponse } from 'hono/client';

const TOKEN_KEY = 'budget.token';

export const tokenStore = {
  get: (): string | null => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear: () => {
    localStorage.removeItem(TOKEN_KEY);
  },
};

/** Whether what another tab did to this browser's storage changed who's signed in. A null key is all of it emptied. */
export const isTokenChange = ({ key }: StorageEvent) => key === TOKEN_KEY || key === null;

/** What this device keeps of someone's budget, besides choices about how pages look. */
const KEPT = /^budget\.(cache$|last)/;

/** Forgets whoever was signed in, so none of their budget is here for the next person, who may be someone else. */
export function forgetEverything() {
  tokenStore.clear();
  for (const key of Object.keys(localStorage)) if (KEPT.test(key)) localStorage.removeItem(key);
}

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

/**
 * Fully typed API client: request and response types come straight from the
 * Hono routes in @budget/api, so the frontend and backend can't drift apart.
 */
export const client = hc<AppType>(window.location.origin, {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const token = tokenStore.get();
    if (token) headers.set('authorization', `Bearer ${token}`);
    const response = await fetch(input, { ...init, headers });
    // Unless it was asked with a token replaced since, such as by changing your password or signing in as someone else.
    if (response.status === 401 && token && token === tokenStore.get()) {
      forgetEverything();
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
