import { log } from '#src/log.ts';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { MonzoError } from '#src/monzo/monzo-error.ts';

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
  if (error instanceof ApprovalPendingError) {
    return context.json({ error: error.message, code: 'approval_pending' }, HttpStatus.Conflict);
  }
  if (error instanceof ReconnectRequiredError) {
    return context.json({ error: error.message, code: 'reconnect_required' }, HttpStatus.Conflict);
  }
  if (error instanceof MonzoError) {
    return context.json({ error: error.message }, HttpStatus.BadGateway);
  }
  log.error(error);
  return context.json({ error: 'Something went wrong' }, HttpStatus.ServerError);
}
