import { hasText } from '@budget/core';
import { hc } from 'hono/client';
import type { AppType } from '@budget/api';
import { tokenStore, forgetEverything, SIGNED_OUT_EVENT } from './token-store.ts';

const UNAUTHORISED = 401;

export const client = hc<AppType>(location.origin, {
  fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const token = tokenStore.get();
    if (hasText(token)) {
      headers.set('authorization', `Bearer ${token}`);
    }
    const response = await fetch(input, { ...init, headers });
    if (hasText(token) && response.status === UNAUTHORISED && token === tokenStore.get()) {
      forgetEverything();
      dispatchEvent(new Event(SIGNED_OUT_EVENT));
    }
    return response;
  },
}).api;
