import { z } from 'zod';
import { amountSchema, isoDateSchema } from './fields.ts';
import { isShortTarget, TARGET_KINDS, TARGET_MODES, TARGET_UNITS } from '#src/targets.ts';
import { MAX_REPEAT } from '#src/matching.ts';

export const targetSchema = z
  .object({
    amount: amountSchema.nonnegative().nullable(),
    kind: z.enum(TARGET_KINDS).default('monthly'),
    mode: z.enum(TARGET_MODES).default('refill'),
    dueDate: isoDateSchema.nullable().default(null),
    repeat: z.boolean().default(true),
    every: z.number().int().min(1).max(MAX_REPEAT).default(1),
    unit: z.enum(TARGET_UNITS).default('month'),
  })
  .refine((target) => target.repeat || target.dueDate !== null, {
    error: 'Choose when a target that doesn’t repeat is due',
    path: ['dueDate'],
  })

  .refine((target) => target.amount === null || target.dueDate !== null || (target.kind === 'monthly' && isShortTarget(target)), {
    error: 'Choose when the target is due',
    path: ['dueDate'],
  });
