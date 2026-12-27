import { targetSchema } from './targets.ts';
import {
  idSchema,
  monthSchema,
  nameSchema,
  amountSchema,
  isoDateSchema,
  nullableIdSchema,
} from './fields.ts';
import { z } from 'zod';
import { frequencySchema, scheduleCategorySchema } from './schedules.ts';

const MAX_SCENARIO_CHANGES = 2000;

const MAX_SCENARIO_ID_LENGTH = 100;

const scenarioTargetSchema = targetSchema.safeExtend({
  categoryId: idSchema,
  month: monthSchema,
  until: monthSchema.nullable().default(null),
});

const scenarioSnoozeSchema = z.object({
  categoryId: idSchema,
  month: monthSchema,
  snoozed: z.boolean(),
});

const scenarioPaymentSchema = z
  .object({
    id: idSchema.max(MAX_SCENARIO_ID_LENGTH),
    name: nameSchema,
    amount: amountSchema.refine((amount) => amount !== 0, 'Enter an amount'),
    frequency: frequencySchema,
    date: isoDateSchema,
    until: isoDateSchema.nullable().default(null),
    categoryId: scheduleCategorySchema.default(null),
    isSalary: z.boolean().default(false),
    fromTarget: z.boolean().default(false),
    recurringId: nullableIdSchema.default(null),
  })
  .refine(({ date, until }) => until === null || until >= date, {
    error: 'It must end after the first payment',
    path: ['until'],
  });

const scenarioStopSchema = z.object({ recurringId: idSchema, from: isoDateSchema });

export const scenarioOverlaySchema = z.object({
  targets: z.array(scenarioTargetSchema).max(MAX_SCENARIO_CHANGES),
  snoozes: z.array(scenarioSnoozeSchema).max(MAX_SCENARIO_CHANGES),
  payments: z.array(scenarioPaymentSchema).max(MAX_SCENARIO_CHANGES),
  stopped: z.array(scenarioStopSchema).max(MAX_SCENARIO_CHANGES),
});

export const scenarioSchema = z.object({ name: nameSchema, overlay: scenarioOverlaySchema });

export type ScenarioInput = z.infer<typeof scenarioSchema>;

export type ScenarioOverlay = z.infer<typeof scenarioOverlaySchema>;
