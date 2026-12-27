import { log } from '#src/log.ts';
import { CHANGED_ELSEWHERE } from '@budget/core';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  ApprovalPendingError,
  BadRequestError,
  ChangedElsewhereError,
  NotFoundError,
  ReconnectRequiredError,
} from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';

function conflictCode(error: Error): string | null {
  if (error instanceof ApprovalPendingError) {
    return 'approval_pending';
  }
  if (error instanceof ReconnectRequiredError) {
    return 'reconnect_required';
  }
  return error instanceof ChangedElsewhereError ? CHANGED_ELSEWHERE : null;
}

export function answerError(error: Error, context: Context) {
  if (error instanceof HTTPException) {
    return error.getResponse();
  }
  if (error instanceof NotFoundError) {
    return context.json({ error: error.message }, HttpStatus.NotFound);
  }
  if (error instanceof BadRequestError) {
    return context.json({ error: error.message }, HttpStatus.BadRequest);
  }
  const conflict = conflictCode(error);
  if (conflict !== null) {
    return context.json({ error: error.message, code: conflict }, HttpStatus.Conflict);
  }
  if (error instanceof MonzoError) {
    return context.json({ error: error.message }, HttpStatus.BadGateway);
  }
  log.error(error);
  return context.json({ error: 'Something went wrong' }, HttpStatus.ServerError);
}
