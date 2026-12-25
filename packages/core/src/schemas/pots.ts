import { z } from 'zod';
import { nullableIdSchema, amountSchema, idSchema, MAX_LISTED_IDS } from './fields.ts';

const MAX_ROLLOVER_DAYS = 27;

export const potSettingsSchema = z
  .object({
    accountId: nullableIdSchema,
    laterPotId: nullableIdSchema,
    enabled: z.boolean(),
    rolloverDays: z.number().int().min(0).max(MAX_ROLLOVER_DAYS),
    autoBudgetOnIncome: z.boolean(),
    keepInAccount: amountSchema.nonnegative(),
    hiddenPotIds: z.array(idSchema).max(MAX_LISTED_IDS),
    potMinimums: z.record(z.string().min(1), amountSchema.nonnegative()),
  })
  .partial();

export const potSpendingSchema = z.object({ categoryId: nullableIdSchema });

export type PotSettingsInput = z.infer<typeof potSettingsSchema>;
