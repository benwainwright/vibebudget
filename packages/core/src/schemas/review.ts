import { z } from 'zod';
import { amountSchema, idSchema, MAX_LISTED_IDS, monthSchema } from './fields.ts';

const newTargetSchema = amountSchema.nonnegative().describe('The new target, in whole pence');

const targetChangeSchema = z.object({ categoryId: idSchema, amount: newTargetSchema });

const hasEachOnce = (changes: readonly { categoryId: string }[]) =>
  new Set(changes.map(({ categoryId }) => categoryId)).size === changes.length;

export const reviewChangesSchema = z.object({
  month: monthSchema.describe('The month being reviewed, as get_month_review gives it'),
  changes: z.array(targetChangeSchema).max(MAX_LISTED_IDS).refine(hasEachOnce, 'Change each target once'),
  canTakeFromLater: z
    .boolean()
    .default(false)
    .describe('Whether to take what Ready to Assign can’t cover from what later months have been assigned, the furthest first'),
});

export type ReviewChangesInput = z.infer<typeof reviewChangesSchema>;
