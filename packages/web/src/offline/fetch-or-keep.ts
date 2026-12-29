import { CHANGE_KEY_HEADER, definedOnly, keptChangeSchema } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { signedFetch } from '#src/api/signed-fetch.ts';
import { tokenStore } from '#src/api/token-store.ts';
import { isLostConnection } from './is-lost-connection.ts';
import { NotSentError, type UnsentChange } from './not-sent-error.ts';
import { UnreachableError } from './unreachable-error.ts';

const LONGEST_WAIT_MS = 15_000;

function unsentChange(input: RequestInfo | URL, init: RequestInit): UnsentChange {
  const { method, url, headers } = new Request(input, definedOnly({ method: init.method, headers: init.headers }));
  const { pathname, search } = new URL(url);
  const sent: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
  return {
    id: headers.get(CHANGE_KEY_HEADER),
    method,
    path: `${pathname}${search}`,
    body: keptChangeSchema.shape.body.safeParse(sent).data,
  };
}

async function reached(request: Promise<Response>, lost: () => Error): Promise<Response> {
  try {
    return await request;
  } catch (error) {
    if (!isLostConnection(error)) {
      throw error;
    }
    onlineManager.setOnline(false);
    throw lost();
  }
}

export async function fetchOrKeep(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  if (init.method === 'GET') {
    return reached(signedFetch(input, { cache: 'no-cache', ...init }), () => new UnreachableError());
  }
  if (tokenStore.get() === null) {
    return reached(signedFetch(input, init), () => new UnreachableError());
  }
  const change = unsentChange(input, init);
  if (!onlineManager.isOnline()) {
    throw new NotSentError({ changes: [change], wasTried: false });
  }
  const patience = change.id === null ? {} : { signal: AbortSignal.timeout(LONGEST_WAIT_MS) };
  return reached(signedFetch(input, { ...init, ...patience }), () => new NotSentError({ changes: [change], wasTried: true }));
}
