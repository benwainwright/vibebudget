import { z } from 'zod';
import { NOTIFICATION_KINDS } from '#src/notifications.ts';

export const notificationKindParameterSchema = z.object({ kind: z.enum(NOTIFICATION_KINDS) });

export const notificationChoiceSchema = z.object({ notify: z.boolean(), badge: z.boolean() });
