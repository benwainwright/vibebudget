import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { ApprovalPendingError, BadRequestError, NotFoundError, ReconnectRequiredError } from '../errors.ts';
import { HttpStatus } from '../http-status.ts';
import { MonzoError } from '../monzo/client.ts';

/** Says what went wrong, for a person to read. */
export function answerError(error: Error, c: Context) {
  if (error instanceof HTTPException) return error.getResponse();
  if (error instanceof NotFoundError) return c.json({ error: error.message }, HttpStatus.NotFound);
  if (error instanceof BadRequestError) return c.json({ error: error.message }, HttpStatus.BadRequest);
  if (error instanceof ApprovalPendingError) return c.json({ error: error.message, code: 'approval_pending' }, HttpStatus.Conflict);
  if (error instanceof ReconnectRequiredError) return c.json({ error: error.message, code: 'reconnect_required' }, HttpStatus.Conflict);
  if (error instanceof MonzoError) return c.json({ error: error.message }, HttpStatus.BadGateway);
  console.error(error);
  return c.json({ error: 'Something went wrong' }, HttpStatus.ServerError);
}
