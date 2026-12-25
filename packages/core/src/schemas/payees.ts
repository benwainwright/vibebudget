import { z } from 'zod';
import { MAX_PAYEE_LENGTH, MAX_LISTED_IDS, payeeSchema } from './fields.ts';
import { tagsSchema } from './tags.ts';

const payeeName = z.string().max(MAX_PAYEE_LENGTH);

const payeeNames = z.array(payeeName).max(MAX_LISTED_IDS);

const FEWEST_ALIKE = 2;

export const mergePayeesSchema = z.object({
  payees: payeeNames.min(1),
  name: payeeSchema.min(1, 'Give the payee a name'),

  addRules: z.boolean().default(true),
});

export type MergePayeesInput = z.infer<typeof mergePayeesSchema>;

export const notSamePayeesSchema = z.union([
  z.object({ payees: payeeNames.min(FEWEST_ALIKE) }),

  z.object({ payee: payeeName, others: payeeNames.min(1) }),
]);

export type NotSamePayeesInput = z.infer<typeof notSamePayeesSchema>;

export interface PayeeSummary {
  name: string;
  count: number;
  lastDate: string;

  renamedFrom: number;

  tags: string[];
}

export const payeeTagsSchema = z.object({
  payee: payeeSchema.min(1),
  tags: tagsSchema,
});

export type PayeeTagsInput = z.infer<typeof payeeTagsSchema>;
