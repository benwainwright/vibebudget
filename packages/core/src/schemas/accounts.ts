import { z } from 'zod';
import { nullableIdSchema, nameSchema, amountSchema, isoDateSchema, idSchema, isChanging, NOTHING_TO_CHANGE } from './fields.ts';
import { ACCOUNT_TYPES } from '#src/types.ts';

const WITHDRAWALS_FROM =
  'For a cash account in the budget: the category that money moved into it comes out of, from this month on, or null for Ready to Assign.';

const CURRENCY_CODE = /^[A-Z]{3}$/;

export const newAccountSchema = z.object({
  name: nameSchema,
  type: z.enum(ACCOUNT_TYPES),
  onBudget: z.boolean().default(true),
  currency: z.string().regex(CURRENCY_CODE, 'Expected a currency code, such as GBP').default('GBP'),
  startingBalance: amountSchema.default(0),
  startingDate: isoDateSchema.optional(),
  withdrawalsFrom: nullableIdSchema.default(null).describe(WITHDRAWALS_FROM),
});

export const updateAccountSchema = z
  .object({
    name: nameSchema.optional(),
    type: z.enum(ACCOUNT_TYPES).optional(),
    onBudget: z.boolean().optional(),
    closed: z.boolean().optional(),
    hidden: z.boolean().optional(),
    withdrawalsFrom: nullableIdSchema.optional().describe(WITHDRAWALS_FROM),
  })
  .refine(isChanging, NOTHING_TO_CHANGE);

export const startBankLinkSchema = z.object({
  redirectOrigin: z.url(),
});

export const completeBankLinkSchema = z.object({ code: idSchema.optional() });

export type CreateAccountInput = z.infer<typeof newAccountSchema>;

export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
