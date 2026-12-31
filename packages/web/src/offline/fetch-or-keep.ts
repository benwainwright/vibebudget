import { CHANGE_KEY_HEADER, pickDefined, keptChangeSchema } from '@budget/core';
import { onlineManager } from '@tanstack/react-query';
import { fetchSigned } from '#src/api/signed-fetch.ts';
import { tokenStore } from '#src/api/token-store.ts';
import { isLostConnection } from './is-lost-connection.ts';
import { NotSentError, type UnsentChange } from './not-sent-error.ts';
import { UnreachableError } from './unreachable-error.ts';

const LONGEST_WAIT_MS = 15_000;

function buildUnsentChange(input: RequestInfo | URL, init: RequestInit): UnsentChange {
  const { method, url, headers } = new Request(input, pickDefined({ method: init.method, headers: init.headers }));
  const { pathname, search } = new URL(url);
  const sent: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
  return {
    id: headers.get(CHANGE_KEY_HEADER),
    method,
    path: `${pathname}${search}`,
    body: keptChangeSchema.shape.body.safeParse(sent).data,
  };
}

async function markReached(request: Promise<Response>, lost: () => Error): Promise<Response> {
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
  const isRead = init.method === 'GET';
  if (isRead || tokenStore.get() === null) {
    const options: RequestInit = isRead ? { cache: 'no-cache', ...init } : init;
    return markReached(fetchSigned(input, options), () => new UnreachableError());
  }
  const change = buildUnsentChange(input, init);
  if (!onlineManager.isOnline()) {
    throw new NotSentError({ changes: [change], wasTried: false });
  }
  const patience = change.id === null ? {} : { signal: AbortSignal.timeout(LONGEST_WAIT_MS) };
  return markReached(fetchSigned(input, { ...init, ...patience }), () => new NotSentError({ changes: [change], wasTried: true }));
}
