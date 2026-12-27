import { hasText } from '#src/text.ts';
import { z } from 'zod';
import { parseQuery } from '#src/query/parse.ts';
import {
  payeeSchema,
  memoSchema,
  nameSchema,
  nullableIdSchema,
  hasTransferAccount,
  TRANSFER_NEEDS_ACCOUNT,
  idSchema,
  isChanging,
  NOTHING_TO_CHANGE,
} from './fields.ts';

const MAX_QUERY_LENGTH = 2000;

export const querySchema = z
  .string()
  .trim()
  .min(1, 'Enter a query to match transactions with')
  .max(MAX_QUERY_LENGTH)
  .superRefine((text, context) => {
    const parsed = parseQuery(text);
    if (!parsed.ok) {
      context.addIssue({ code: 'custom', message: parsed.error.message });
    }
  });

export const RULE_DOES_NOTHING = 'Choose a category or memo for the rule to set, or a name to rename the payee to';

const rulePayee = payeeSchema.nullable().transform((value) => (hasText(value) ? value : null));

const ruleMemo = memoSchema.nullable();

export const ruleSchema = z
  .object({
    name: nameSchema,
    enabled: z.boolean().default(true),
    query: querySchema,
    categoryId: nullableIdSchema.default(null),

    transferAccountId: nullableIdSchema.default(null),

    payee: rulePayee.default(null),

    memo: ruleMemo.default(null),
  })
  .refine(hasTransferAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] })
  .refine((rule) => rule.categoryId !== null || rule.payee !== null || rule.memo !== null, {
    error: RULE_DOES_NOTHING,
    path: ['categoryId'],
  });

export const updateRuleSchema = z
  .object({
    name: nameSchema.optional(),
    enabled: z.boolean().optional(),
    query: querySchema.optional(),
    categoryId: nullableIdSchema.optional(),
    transferAccountId: nullableIdSchema.optional(),
    payee: rulePayee.optional(),
    memo: ruleMemo.optional(),
  })
  .refine(isChanging, NOTHING_TO_CHANGE);

export const reorderSchema = z.object({ ids: z.array(idSchema).min(1) });

export const previewMatchSchema = z.object({ query: querySchema });

export type RuleInput = z.infer<typeof ruleSchema>;

export type UpdateRuleInput = z.infer<typeof updateRuleSchema>;
