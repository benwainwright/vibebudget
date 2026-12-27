import { isAnyOf } from '#src/lookup.ts';
import {
  idSchema,
  nameSchema,
  amountSchema,
  isoDateSchema,
  MAX_SPLIT_PARTS,
  NEEDS_TWO_PARTS,
} from './fields.ts';
import { TRANSFER_CATEGORY_ID } from '#src/types.ts';
import { z } from 'zod';
import { type CustomFrequency, MAX_REPEAT, FREQUENCIES } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { REPEAT_UNITS } from '#src/repeats.ts';
import { isIsoDate } from '#src/month.ts';
import { querySchema } from './rules.ts';

export const scheduleCategorySchema = idSchema
  .refine(
    (id) => id !== TRANSFER_CATEGORY_ID,
    'A scheduled payment can’t be a transfer; use a rule for that',
  )
  .nullable();

const customFrequency = z.custom<CustomFrequency>(
  (value) => {
    const [, count, unit] = /^every ([1-9]\d{0,2}) (\w+)$/.exec(String(value)) ?? [];
    return Number(count) <= MAX_REPEAT && isAnyOf(REPEAT_UNITS, unit);
  },
  `Choose how often it repeats, up to every ${String(MAX_REPEAT)}`,
);

export const frequencySchema = z
  .union([z.enum(FREQUENCIES), customFrequency])
  .describe(
    `${FREQUENCIES.join(', ')}, or every and a number of ${REPEAT_UNITS.join(', ')}, such as every 6 weeks`,
  );

const NEEDS_DATE = 'Choose a date, or the budget and forecast will leave it out';

const scheduleDate = z
  .string(NEEDS_DATE)
  .refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD')
  .describe('A date as YYYY-MM-DD');

export const recurringSchema = z
  .object({
    name: nameSchema,
    frequency: frequencySchema,
    categoryId: scheduleCategorySchema.default(null),
    query: querySchema,
    amount: amountSchema.nullable().default(null),
    anchorDate: scheduleDate,
    nextDate: isoDateSchema.nullable().default(null),
    isSalary: z.boolean().default(false),
  })
  .refine(({ anchorDate, nextDate }) => nextDate === null || nextDate > anchorDate, {
    error: 'The next payment must come after the first',
    path: ['nextDate'],
  });

export const updateRecurringSchema = z
  .object({
    name: nameSchema.optional(),
    frequency: frequencySchema.optional(),
    categoryId: scheduleCategorySchema.optional(),
    query: querySchema.optional(),
    amount: amountSchema.nullable().optional(),
    anchorDate: scheduleDate.optional(),
    nextDate: isoDateSchema.nullable().optional(),
    isSalary: z.boolean().optional(),
  })
  .refine(({ frequency, anchorDate }) => frequency !== 'once' || anchorDate !== undefined, {
    error: NEEDS_DATE,
    path: ['anchorDate'],
  });

const schedulePartSchema = z.object({
  categoryId: idSchema.refine(
    (id) => id !== TRANSFER_CATEGORY_ID,
    'Part of a scheduled payment can’t be a transfer',
  ),
  amount: amountSchema,
});

const schedulePartsSchema = z
  .array(schedulePartSchema)
  .max(MAX_SPLIT_PARTS)
  .refine((splits) => splits.length !== 1, NEEDS_TWO_PARTS);

const isMoneyIn = (amount: Minor | null) => amount !== null && amount > 0;

export const paymentChangeSchema = z
  .object({
    date: isoDateSchema,
    amount: amountSchema.nullable(),
    splits: schedulePartsSchema.default([]),
  })
  .refine(
    ({ amount, splits }) =>
      splits.length === 0 || splits.reduce((total, part) => total + part.amount, 0) === amount,
    {
      error: 'The parts must add up to the amount',
      path: ['splits'],
    },
  )
  .refine(
    ({ amount, splits }) =>
      splits.every((part) => part.amount !== 0 && part.amount > 0 === isMoneyIn(amount)),
    {
      error: 'Each part needs an amount, going the same way as the payment',
      path: ['splits'],
    },
  );

export type RecurringInput = z.infer<typeof recurringSchema>;

export type PaymentChangeInput = z.infer<typeof paymentChangeSchema>;

export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;
