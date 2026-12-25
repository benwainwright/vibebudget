import { createAccessTokenSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { idParam, type AppContext } from './context.ts';
import { HttpStatus } from '../http-status.ts';

/** Making and revoking tokens for reaching the API from other programs. */
export function accessTokenRoutes({ person, repository, now }: AppContext) {
  return new Hono()
    .get('/access-tokens', async (c) => c.json(await repository.accessTokens.listAccessTokens(), HttpStatus.Ok))

    .post('/access-tokens', zValidator('json', createAccessTokenSchema), async (c) =>
      c.json(await repository.accessTokens.createAccessToken(c.req.valid('json'), now(), person.id), HttpStatus.Created),
    )

    .delete('/access-tokens/:id', zValidator('param', idParam), async (c) => {
      await repository.accessTokens.deleteAccessToken(c.req.valid('param').id);
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
