import { z } from 'zod';
import {
  idSchema,
  amountSchema,
  payeeSchema,
  MAX_SPLIT_PARTS,
  NEEDS_TWO_PARTS,
  isoDateSchema,
  noteSchema,
  nullableIdSchema,
  hasTransferAccount,
  TRANSFER_NEEDS_ACCOUNT,
} from './fields.ts';
import { tagsSchema } from './tags.ts';

const splitPartSchema = z
  .object({
    categoryId: idSchema,
    amount: amountSchema,
    payee: payeeSchema.default(''),
    transferAccountId: nullableIdSchema.default(null),
  })
  .refine(hasTransferAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] });

const splitPartsSchema = z
  .array(splitPartSchema)
  .max(MAX_SPLIT_PARTS)
  .refine((splits) => splits.length !== 1, NEEDS_TWO_PARTS);

export const handEntrySchema = z
  .object({
    accountId: idSchema,
    date: isoDateSchema,
    amount: amountSchema,
    payee: payeeSchema.min(1, 'Who was it paid to?'),
    note: noteSchema.default(''),
    tags: tagsSchema.default([]),
    categoryId: nullableIdSchema.default(null),
    transferAccountId: nullableIdSchema.default(null),
    splits: splitPartsSchema.default([]),
  })
  .refine(hasTransferAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] })
  .refine(({ splits, amount }) => splits.length === 0 || splits.reduce((total, split) => total + split.amount, 0) === amount, {
    error: 'The parts must add up to the amount',
    path: ['splits'],
  });

export type HandEntryInput = z.infer<typeof handEntrySchema>;

export const pairSchema = z.object({
  bankTransactionId: idSchema,
  splits: splitPartsSchema.optional(),
});

export const pairPendingSchema = z.object({
  accountId: idSchema,
  importId: idSchema,
});

export const splitsSchema = z.object({ splits: splitPartsSchema });
