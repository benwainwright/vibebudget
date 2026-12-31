import { declareEtag } from '#src/app/answer-not-modified.ts';
import { MS_PER_MINUTE, loginSchema, hasText } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { createSessionToken } from '#src/auth.ts';
import type { People } from '#src/people.ts';
import { HttpStatus } from '#src/http-status.ts';

export const SIGN_IN_ATTEMPTS = 10;
const SIGN_IN_WINDOW_MINUTES = 15;
export const SIGN_IN_WINDOW_MS = SIGN_IN_WINDOW_MINUTES * MS_PER_MINUTE;

function readClientAddress(forwarded: string | undefined): string {
  const nearest = forwarded?.split(',', 1)[0]?.trim();
  return hasText(nearest) ? nearest : 'unknown';
}

class SignInLimiter {
  private readonly failures = new Map<string, number[]>();

  public isBlocked(address: string, at: Date): boolean {
    return this.listRecentFailures(address, at).length >= SIGN_IN_ATTEMPTS;
  }

  public recordFailure(address: string, at: Date): void {
    this.listRecentFailures(address, at).push(at.getTime());
  }

  private listRecentFailures(address: string, at: Date): number[] {
    const since = at.getTime() - SIGN_IN_WINDOW_MS;
    const times = (this.failures.get(address) ?? []).filter((time) => time > since);
    this.failures.set(address, times);
    return times;
  }
}

const declareHealthEtag = declareEtag(() => 'ok');

export function createAuthRoutes({ people, authSecret, now }: { people: People; authSecret: string; now: () => Date }) {
  const signIns = new SignInLimiter();
  return new Hono()
    .get('/health', declareHealthEtag, (context) => context.json({ ok: true }))

    .post('/auth/login', zValidator('json', loginSchema), async (context) => {
      const caller = readClientAddress(context.req.header('x-forwarded-for'));
      if (signIns.isBlocked(caller, now())) {
        return context.json({ error: 'Too many wrong passwords. Try again in a few minutes.' }, HttpStatus.TooManyRequests);
      }
      const { name, password } = context.req.valid('json');
      const person = await people.signIn(name, password);
      if (!person) {
        signIns.recordFailure(caller, now());
        return context.json({ error: 'Wrong name or password' }, HttpStatus.Unauthorized);
      }
      return context.json(
        {
          token: await createSessionToken({
            session: { personId: person.id, version: person.sessionVersion },
            secret: authSecret,
            now: now(),
          }),
        },
        HttpStatus.Ok,
      );
    });
}
