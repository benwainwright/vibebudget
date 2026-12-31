import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { notificationChoiceSchema, notificationKindParameterSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createNotificationsRoutes({ withData, warnings }: AppContext) {
  return new Hono()
    .get('/settings/notifications', withData({ read: ['settings.getNotificationSettings'] }), async (request) =>
      request.json(await request.var.data.settings.getNotificationSettings(), HttpStatus.Ok),
    )

    .put(
      '/settings/notifications/:kind',
      withData({ write: ['settings'] }),
      zValidator('param', notificationKindParameterSchema),
      zValidator('json', notificationChoiceSchema),
      async (request) =>
        request.json(
          await request.var.data.settings.setNotificationChoice(request.req.valid('param').kind, request.req.valid('json')),
          HttpStatus.Ok,
        ),
    )

    .get('/notifications/counts', declareResponseEtag, async (request) => request.json(await warnings.readCounts(), HttpStatus.Ok));
}
