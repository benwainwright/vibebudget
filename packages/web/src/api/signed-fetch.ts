import { hasText } from '@budget/core';
import { forgetEverything } from './forget-everything.ts';
import { tokenStore, SIGNED_OUT_EVENT } from './token-store.ts';

const UNAUTHORISED = 401;

export async function signedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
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
}
