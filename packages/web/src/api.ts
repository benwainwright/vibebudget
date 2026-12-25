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

export const isTokenChange = ({ key }: StorageEvent) => key === TOKEN_KEY || key === null;

const KEPT = /^budget\.(cache$|last)/;

export function forgetEverything() {
  tokenStore.clear();
  for (const key of Object.keys(localStorage)) if (KEPT.test(key)) localStorage.removeItem(key);
}

export const SIGNED_OUT_EVENT = 'budget:signed-out';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const client = hc<AppType>(window.location.origin, {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const token = tokenStore.get();
    if (token) headers.set('authorization', `Bearer ${token}`);
    const response = await fetch(input, { ...init, headers });
    if (response.status === 401 && token && token === tokenStore.get()) {
      forgetEverything();
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    }
    return response;
  },
}).api;

type Success<T extends ClientResponse<unknown>> = Awaited<ReturnType<typeof parseResponse<T>>>;

export async function unwrap<T extends ClientResponse<unknown>>(request: Promise<T>): Promise<Success<T>> {
  const response = await request;
  const body = (await response.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
  if (!response.ok) {
    const message = typeof body.error === 'string' ? body.error : 'That didn’t work. Please check what you entered and try again.';
    throw new ApiError(response.status, message, typeof body.code === 'string' ? body.code : undefined);
  }
  return body as Success<T>;
}
