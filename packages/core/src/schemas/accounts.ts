import { z } from 'zod';
import { nameSchema, amountSchema, isoDateSchema, idSchema, isChanging, NOTHING_TO_CHANGE } from './fields.ts';
import { ACCOUNT_TYPES } from '#src/types.ts';

const CURRENCY_CODE_LENGTH = 3;

export const newAccountSchema = z.object({
  name: nameSchema,
  type: z.enum(ACCOUNT_TYPES),
  onBudget: z.boolean().default(true),
  currency: z.string().length(CURRENCY_CODE_LENGTH).default('GBP'),
  startingBalance: amountSchema.default(0),
  startingDate: isoDateSchema.optional(),
});

export const updateAccountSchema = z
  .object({
    name: nameSchema.optional(),
    type: z.enum(ACCOUNT_TYPES).optional(),
    onBudget: z.boolean().optional(),
    closed: z.boolean().optional(),
    hidden: z.boolean().optional(),
  })
  .refine(isChanging, NOTHING_TO_CHANGE);

export const startBankLinkSchema = z.object({
  redirectOrigin: z.url(),
});

export const completeBankLinkSchema = z.object({ code: idSchema.optional() });

export type CreateAccountInput = z.infer<typeof newAccountSchema>;

export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
