import { z } from 'zod';
import { isoDateSchema, monthSchema, idSchema } from './fields.ts';
import { isMonth, lastDayOf, monthRange, monthOf, addMonths, dayPartOf } from '#src/month.ts';
import { MONTHS_PER_YEAR } from '#src/units.ts';

export const MAX_REPORT_MONTHS = 60;

export const reportQuerySchema = z
  .object({
    from: z.union([isoDateSchema, monthSchema]),
    to: z.union([isoDateSchema, monthSchema]),
  })
  .transform(({ from, to }) => ({
    from: isMonth(from) ? `${from}-01` : from,
    to: isMonth(to) ? lastDayOf(to) : to,
  }))
  .refine(({ from, to }) => from <= to, 'The first day must come before the last')
  .refine(
    ({ from, to }) => monthRange(monthOf(from), monthOf(to)).length <= MAX_REPORT_MONTHS,
    `A report covers at most ${String(MAX_REPORT_MONTHS)} months`,
  );

export const MAX_BUDGET_MONTHS = 24;

export const budgetMonthsQuerySchema = z.object({
  months: z
    .string()
    .transform((months) => months.split(','))
    .pipe(z.array(monthSchema).max(MAX_BUDGET_MONTHS)),
});

export const MAX_UPCOMING_MONTHS = 60;

export const upcomingQuerySchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .refine(({ from, to }) => from <= to, 'The first day must come before the last')
  .refine(
    ({ from, to }) => to < addMonths(monthOf(from), MAX_UPCOMING_MONTHS) + `-${dayPartOf(from)}`,
    `Pick dates less than ${String(MAX_UPCOMING_MONTHS / MONTHS_PER_YEAR)} years apart`,
  );

export const NO_CATEGORY = 'none';

export const reportActivityQuerySchema = z.intersection(
  reportQuerySchema,
  z.object({
    kind: z.enum(['spending', 'income']),
    categories: idSchema.transform((ids) =>
      ids.split(',').map((id) => (id === NO_CATEGORY ? null : id)),
    ),
  }),
);

export const MAX_FORECAST_MONTHS = 60;

export const forecastQuerySchema = z
  .object({
    months: z.coerce.number().int().min(0).max(MAX_FORECAST_MONTHS).default(MONTHS_PER_YEAR),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),

    scenario: idSchema.optional(),
  })
  .refine(
    ({ from, to }) => (from === undefined) === (to === undefined),
    'Pick both the first day and the last',
  )
  .refine(({ from = '', to = '' }) => from <= to, 'The first day must come before the last');
