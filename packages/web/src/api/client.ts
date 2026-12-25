import { hc } from 'hono/client';
import type { AppType } from '@budget/api';
import { tokenStore, forgetEverything, SIGNED_OUT_EVENT } from './token-store.ts';

export const client = hc<AppType>(location.origin, {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const token = tokenStore.get();
    if (token) headers.set('authorization', `Bearer ${token}`);
    const response = await fetch(input, { ...init, headers });
    if (response.status === 401 && token && token === tokenStore.get()) {
      forgetEverything();
      globalThis.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    }
    return response;
  },
}).api;
