import { timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { sign, verify } from 'hono/jwt';

const SESSION_DAYS = 30;

/** Compares two secrets in constant time. */
export function secretsMatch(provided: string, expected: string): boolean {
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(provided), hash(expected));
}

/**
 * The secret in the address Monzo sends webhooks to. Monzo doesn't sign its
 * webhooks, so only a caller who knows the address can make the app sync.
 */
export function webhookSecret(authSecret: string): string {
  return createHmac('sha256', authSecret).update('monzo-webhook').digest('hex').slice(0, 32);
}

export async function createSessionToken(secret: string, now: Date): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return sign({ sub: 'owner', iat: issuedAt, exp: issuedAt + SESSION_DAYS * 24 * 60 * 60 }, secret, 'HS256');
}

export async function isValidSessionToken(token: string, secret: string): Promise<boolean> {
  try {
    await verify(token, secret, 'HS256');
    return true;
  } catch {
    return false;
  }
}
