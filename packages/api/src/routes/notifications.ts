import { declareDataEtag } from '#src/app/data-etag.ts';
import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { notificationChoiceSchema, notificationKindParameterSchema } from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { AppContext } from './context.ts';
import { HttpStatus } from '#src/http-status.ts';

export function createNotificationsRoutes({ repository, warnings }: AppContext) {
  return new Hono()
    .get('/settings/notifications', declareDataEtag(repository, { sources: ['settings', 'notifications'] }), async (request) =>
      request.json(await repository.settings.getNotificationSettings(), HttpStatus.Ok),
    )

    .put(
      '/settings/notifications/:kind',
      zValidator('param', notificationKindParameterSchema),
      zValidator('json', notificationChoiceSchema),
      async (request) =>
        request.json(
          await repository.settings.setNotificationChoice(request.req.valid('param').kind, request.req.valid('json')),
          HttpStatus.Ok,
        ),
    )

    .get('/notifications/counts', declareResponseEtag, async (request) => request.json(await warnings.readCounts(), HttpStatus.Ok));
}
