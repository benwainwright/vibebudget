import { newAccessTokenSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParameter, type AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createAccessTokenRoutes({ person, withData, readNow: now }: AppContext) {
  return new Hono()
    .get('/access-tokens', withData({ read: ['accessTokens.listAccessTokens'] }), async (request) =>
      request.json(await request.var.data.accessTokens.listAccessTokens(), HttpStatus.Ok),
    )

    .post('/access-tokens', withData({ write: ['accessTokens'] }), zValidator('json', newAccessTokenSchema), async (request) =>
      request.json(
        await request.var.data.accessTokens.createAccessToken({ input: request.req.valid('json'), now: now(), personId: person.id }),
        HttpStatus.Created,
      ),
    )

    .delete('/access-tokens/:id', withData({ write: ['accessTokens'] }), zValidator('param', idParameter), async (request) => {
      await request.var.data.accessTokens.deleteAccessToken(request.req.valid('param').id);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
