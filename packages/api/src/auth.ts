import { z } from 'zod';
import { MS_PER_SECOND, SECONDS_PER_DAY } from '@budget/core';
import { timingSafeEqual, createHash, createHmac } from 'node:crypto';
import { sign, verify } from 'hono/jwt';

export const OWNER_ID = 'owner';

const SESSION_DAYS = 30;
const WEBHOOK_SECRET_LENGTH = 32;

const hash = (value: string) => createHash('sha256').update(value).digest();

export function areSecretsEqual(provided: string, expected: string): boolean {
  return timingSafeEqual(hash(provided), hash(expected));
}

export function webhookSecret(authSecret: string, personId: string): string {
  const about = personId === OWNER_ID ? 'monzo-webhook' : `monzo-webhook:${personId}`;
  return createHmac('sha256', authSecret)
    .update(about)
    .digest('hex')
    .slice(0, WEBHOOK_SECRET_LENGTH);
}

export interface Session {
  personId: string;
  version: number;
}

const sessionSchema = z.object({ sub: z.string(), ver: z.number().default(0) });

interface CreateSessionTokenInput {
  session: Session;
  secret: string;
  now: Date;
}

export async function createSessionToken({
  session: { personId, version },
  secret,
  now,
}: CreateSessionTokenInput): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / MS_PER_SECOND);
  return sign(
    { sub: personId, ver: version, iat: issuedAt, exp: issuedAt + SESSION_DAYS * SECONDS_PER_DAY },
    secret,
    'HS256',
  );
}

export async function readSessionToken(token: string, secret: string): Promise<Session | null> {
  try {
    const { sub, ver } = sessionSchema.parse(await verify(token, secret, 'HS256'));
    return { personId: sub, version: ver };
  } catch {
    return null;
  }
}
