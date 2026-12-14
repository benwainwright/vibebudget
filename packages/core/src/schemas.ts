import { z } from 'zod';
import { isIsoDate, isMonth } from './month.ts';
import { ACCOUNT_TYPES, BANK_PROVIDERS } from './types.ts';

export const monthSchema = z.string().refine(isMonth, 'Expected a month in the form YYYY-MM');
export const isoDateSchema = z.string().refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD');
/** Minor units (pence). */
export const amountSchema = z.number().int().safe();
const name = z.string().trim().min(1).max(100);

export const loginSchema = z.object({ password: z.string().min(1) });

export const createGroupSchema = z.object({ name });
export const updateGroupSchema = z.object({ name: name.optional(), sortOrder: z.number().int().optional() });

export const createCategorySchema = z.object({ groupId: z.string().min(1), name });
export const updateCategorySchema = z.object({
  name: name.optional(),
  groupId: z.string().min(1).optional(),
  sortOrder: z.number().int().optional(),
  hidden: z.boolean().optional(),
});

export const assignSchema = z.object({ amount: amountSchema });

export const moveMoneySchema = z
  .object({
    fromCategoryId: z.string().min(1),
    toCategoryId: z.string().min(1),
    amount: amountSchema.positive(),
  })
  .refine((value) => value.fromCategoryId !== value.toCategoryId, 'Choose two different categories');

export const createAccountSchema = z.object({
  name,
  type: z.enum(ACCOUNT_TYPES),
  onBudget: z.boolean().default(true),
  currency: z.string().length(3).default('GBP'),
  startingBalance: amountSchema.default(0),
  startingDate: isoDateSchema.optional(),
});

export const updateAccountSchema = z.object({
  name: name.optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  onBudget: z.boolean().optional(),
  closed: z.boolean().optional(),
});

export const createTransactionSchema = z.object({
  accountId: z.string().min(1),
  date: isoDateSchema,
  amount: amountSchema,
  payee: z.string().trim().max(200).default(''),
  memo: z.string().trim().max(500).default(''),
  categoryId: z.string().min(1).nullable().default(null),
});

export const updateTransactionSchema = z.object({
  date: isoDateSchema.optional(),
  amount: amountSchema.optional(),
  payee: z.string().trim().max(200).optional(),
  memo: z.string().trim().max(500).optional(),
  categoryId: z.string().min(1).nullable().optional(),
});

export const transactionQuerySchema = z.object({
  accountId: z.string().min(1).optional(),
  month: monthSchema.optional(),
  uncategorised: z.enum(['true', 'false']).optional(),
});

const bankProvider = z.enum(BANK_PROVIDERS);

export const institutionsQuerySchema = z.object({ country: z.string().length(2), provider: bankProvider.optional() });

export const startBankLinkSchema = z.object({
  institutionId: z.string().min(1),
  /** The origin of the web app, used to build the bank's redirect URL. */
  redirectOrigin: z.url(),
  /** Which provider to link through. Defaults to the first one configured. */
  provider: bankProvider.optional(),
});

/** What the bank sent back on the redirect. Enable Banking sends a code; GoCardless sends nothing extra. */
export const completeBankLinkSchema = z.object({ code: z.string().min(1).optional() });

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type MoveMoneyInput = z.infer<typeof moveMoneySchema>;
