import { REVALIDATE_CACHE_CONTROL, isRevalidated, toIsoDate } from '@budget/core';
import type { MiddlewareHandler } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { Person } from '#src/people.ts';
import type { SignedIn } from '#src/routes/people.ts';
import type { OpenBudget } from './open-budgets.ts';

export interface DataVersion {
  buildId: string;
  now: () => Date;
  budgetOf: (person: Person) => Promise<OpenBudget>;
}

async function budgetEtag(
  person: Person,
  { buildId, now, budgetOf }: DataVersion,
): Promise<string> {
  const { repository } = await budgetOf(person);
  return `W/"${buildId}.${person.id}.${String(await repository.copies.dataVersion())}.${toIsoDate(now())}"`;
}

export function answerNotModified(version: DataVersion): MiddlewareHandler<SignedIn> {
  return async (context, next) => {
    if (context.req.method !== 'GET' || !isRevalidated(context.req.path)) {
      return next();
    }
    const etag = await budgetEtag(context.get('person'), version);
    const headers = { etag, 'cache-control': REVALIDATE_CACHE_CONTROL, vary: 'authorization' };
    if (context.req.header('if-none-match') === etag) {
      return context.body(null, HttpStatus.NotModified, headers);
    }
    await next();
    if (context.res.status !== HttpStatus.Ok) {
      return;
    }
    for (const [name, value] of Object.entries(headers)) {
      context.res.headers.set(name, value);
    }
  };
}
