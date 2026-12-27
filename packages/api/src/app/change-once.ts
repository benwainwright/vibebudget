import { CHANGE_KEY_HEADER, STILL_SAVING, hasText } from '@budget/core';
import type { MiddlewareHandler } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { Person } from '#src/people.ts';
import type { SignedIn } from '#src/routes/people.ts';
import type { OpenBudget } from './open-budgets.ts';

interface ChangeOnceInput {
  now: () => Date;
  budgetOf: (person: Person) => Promise<OpenBudget>;
}

export function changeOnce({ now, budgetOf }: ChangeOnceInput): MiddlewareHandler<SignedIn> {
  return async (context, next) => {
    const key = context.req.header(CHANGE_KEY_HEADER);
    if (!hasText(key) || context.req.method === 'GET') {
      return next();
    }
    const { repository } = await budgetOf(context.get('person'));
    const { receivedChanges } = repository;
    if (!(await receivedChanges.isNew(key, now()))) {
      const earlier = await receivedChanges.answerTo(key);
      return earlier
        ? new Response(earlier.answer, {
            status: earlier.status,
            headers: { 'content-type': 'application/json' },
          })
        : context.json(
            { error: 'That change is still being saved', code: STILL_SAVING },
            HttpStatus.Conflict,
          );
    }
    await next();
    await (context.res.ok
      ? receivedChanges.answered(key, {
          status: context.res.status,
          answer: await context.res.clone().text(),
        })
      : receivedChanges.forget(key));
  };
}
