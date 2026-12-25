import { MS_PER_MINUTE, loginSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { createSessionToken } from '../auth.ts';
import type { People } from '../people.ts';
import { HttpStatus } from '../http-status.ts';

/** Wrong passwords allowed from one address in a window before it has to wait. */
export const SIGN_IN_ATTEMPTS = 10;
const SIGN_IN_WINDOW_MINUTES = 15;
export const SIGN_IN_WINDOW_MS = SIGN_IN_WINDOW_MINUTES * MS_PER_MINUTE;

/** The caller's address: the first in X-Forwarded-For (set by Vercel), or one shared bucket without it. */
const clientAddress = (forwarded: string | undefined) => forwarded?.split(',')[0]?.trim() || 'unknown';

/**
 * Slows down password guessing: after too many wrong passwords from one
 * address, signing in from it is refused until the window passes. Kept in
 * memory, so each server instance counts on its own.
 */
class SignInLimiter {
  private readonly failures = new Map<string, number[]>();

  private recent(address: string, at: Date): number[] {
    const since = at.getTime() - SIGN_IN_WINDOW_MS;
    const times = (this.failures.get(address) ?? []).filter((time) => time > since);
    this.failures.set(address, times);
    return times;
  }

  blocked(address: string, at: Date): boolean {
    return this.recent(address, at).length >= SIGN_IN_ATTEMPTS;
  }

  failed(address: string, at: Date): void {
    this.recent(address, at).push(at.getTime());
  }
}

/** Health checks and signing in. */
export function authRoutes(people: People, authSecret: string, now: () => Date) {
  const signIns = new SignInLimiter();
  return new Hono()
    .get('/health', (c) => c.json({ ok: true }))

    .post('/auth/login', zValidator('json', loginSchema), async (c) => {
      const caller = clientAddress(c.req.header('x-forwarded-for'));
      if (signIns.blocked(caller, now())) {
        return c.json({ error: 'Too many wrong passwords. Try again in a few minutes.' }, HttpStatus.TooManyRequests);
      }
      const { name, password } = c.req.valid('json');
      const person = await people.signIn(name, password);
      if (!person) {
        signIns.failed(caller, now());
        return c.json({ error: 'Wrong name or password' }, HttpStatus.Unauthorized);
      }
      return c.json(
        { token: await createSessionToken({ personId: person.id, version: person.sessionVersion }, authSecret, now()) },
        HttpStatus.Ok,
      );
    });
}
