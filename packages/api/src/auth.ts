import { MS_PER_SECOND, SECONDS_PER_DAY } from '@budget/core';
import { timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { sign, verify } from 'hono/jwt';

/**
 * The first person, who had the app to themselves before others could be
 * added. Sessions from then name them like this, so they stay signed in.
 */
export const OWNER_ID = 'owner';

const SESSION_DAYS = 30;
const WEBHOOK_SECRET_LENGTH = 32;

/** Compares two secrets in constant time. */
export function secretsMatch(provided: string, expected: string): boolean {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(provided), hash(expected));
}

/**
 * The secret in the address Monzo sends webhooks to. Monzo doesn't sign its
 * webhooks, so only a caller who knows the address can make the app sync. Each
 * person has their own, which says whose budget a payment belongs in.
 */
export function webhookSecret(authSecret: string, personId = OWNER_ID): string {
  // The first person's is as it was before there were others, so Monzo's webhooks still find them.
  const about = personId === OWNER_ID ? 'monzo-webhook' : `monzo-webhook:${personId}`;
  return createHmac('sha256', authSecret).update(about).digest('hex').slice(0, WEBHOOK_SECRET_LENGTH);
}

/** Who a session is for. */
export interface Session {
  personId: string;
  /** Their password's version when they signed in: the session ends when it changes. */
  version: number;
}

export async function createSessionToken({ personId, version }: Session, secret: string, now: Date): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / MS_PER_SECOND);
  return sign({ sub: personId, ver: version, iat: issuedAt, exp: issuedAt + SESSION_DAYS * SECONDS_PER_DAY }, secret, 'HS256');
}

/** The session a token is for, or null if it isn't one of ours or has run out. */
export async function readSessionToken(token: string, secret: string): Promise<Session | null> {
  try {
    const { sub, ver } = await verify(token, secret, 'HS256');
    // Sessions from before there were other people have no version.
    return { personId: sub as string, version: (ver as number | undefined) ?? 0 };
  } catch {
    return null;
  }
}
