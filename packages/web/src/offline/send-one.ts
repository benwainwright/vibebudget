import {
  definedOnly,
  CHANGE_KEY_HEADER,
  CHANGED_ELSEWHERE,
  STILL_SAVING,
  type KeptChange,
} from '@budget/core';
import type { ApiError } from '#src/api/api-error.ts';
import { signedFetch } from '#src/api/signed-fetch.ts';
import { problemIn } from '#src/api/unwrap.ts';
import { isLostConnection } from './is-lost-connection.ts';

export type Outcome =
  | { readonly kind: 'sent'; readonly answer?: unknown }
  | { readonly kind: 'later'; readonly isServerAtFault: boolean }
  | { readonly kind: 'trouble'; readonly message: string; readonly isClash: boolean };

const LONGEST_WAIT_MS = 30_000;
const UNAUTHORISED = 401;
const NOT_FOUND = 404;
const TOO_MANY = 429;
const SERVER_ERROR = 500;

const SENT = { kind: 'sent' } as const;

const request = ({ id, method, path, body, was }: KeptChange) =>
  signedFetch(new URL(path, location.origin), {
    method,
    headers: { [CHANGE_KEY_HEADER]: id, ...(body && { 'content-type': 'application/json' }) },
    ...(body && { body: JSON.stringify(definedOnly({ ...body, was })) }),
    signal: AbortSignal.timeout(LONGEST_WAIT_MS),
  });

function outcomeOf({ status, code, message }: ApiError, change: KeptChange): Outcome {
  if (status === UNAUTHORISED || code === STILL_SAVING) {
    return { kind: 'later', isServerAtFault: false };
  }
  if (status === TOO_MANY || status >= SERVER_ERROR) {
    return { kind: 'later', isServerAtFault: true };
  }
  const isAlreadyGone = status === NOT_FOUND && change.method === 'DELETE';
  return isAlreadyGone ? SENT : { kind: 'trouble', message, isClash: code === CHANGED_ELSEWHERE };
}

export async function sendOne(change: KeptChange): Promise<Outcome> {
  try {
    const response = await request(change);
    return response.ok
      ? { kind: 'sent', answer: await response.json() }
      : outcomeOf(await problemIn(response), change);
  } catch (error) {
    return { kind: 'later', isServerAtFault: !isLostConnection(error) };
  }
}
