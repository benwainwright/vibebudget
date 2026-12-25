import { REVALIDATE_CACHE_CONTROL, isRevalidated, toIsoDate } from '@budget/core';
import type { MiddlewareHandler } from 'hono';
import { HttpStatus } from '../http-status.ts';
import type { Person } from '../people.ts';
import type { SignedIn } from '../routes/people.ts';
import type { OpenBudget } from './open-budgets.ts';

export interface DataVersion {
  /** Which deployment this is, as a new one's answers may have another shape. */
  buildId: string;
  now: () => Date;
  budgetOf: (person: Person) => Promise<OpenBudget>;
}

/** Names what someone's budget holds today. It says whose it is, as two people can use the same browser. */
async function budgetEtag(person: Person, { buildId, now, budgetOf }: DataVersion): Promise<string> {
  const { repository } = await budgetOf(person);
  return `W/"${buildId}.${person.id}.${String(await repository.copies.dataVersion())}.${toIsoDate(now())}"`;
}

/**
 * The home page's data can be kept by the browser, which checks with each request that nothing has
 * changed since: if not, the answer is "not modified" and its data isn't read from the database.
 */
export function answerNotModified(version: DataVersion): MiddlewareHandler<SignedIn> {
  return async (c, next) => {
    if (c.req.method !== 'GET' || !isRevalidated(c.req.path)) return next();
    const etag = await budgetEtag(c.get('person'), version);
    const headers = { etag, 'cache-control': REVALIDATE_CACHE_CONTROL, vary: 'authorization' };
    if (c.req.header('if-none-match') === etag) return c.body(null, HttpStatus.NotModified, headers);
    await next();
    if (c.res.status !== HttpStatus.Ok) return;
    for (const [name, value] of Object.entries(headers)) c.res.headers.set(name, value);
  };
}
