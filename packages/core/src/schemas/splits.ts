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

const handPartSchema = z.object({
  categoryId: idSchema,
  amount: amountSchema,
  payee: payeeSchema.default(''),
});

const handPartsSchema = z
  .array(handPartSchema)
  .max(MAX_SPLIT_PARTS)
  .refine((splits) => splits.length !== 1, NEEDS_TWO_PARTS);

export const handEntrySchema = z
  .object({
    accountId: idSchema,
    date: isoDateSchema,
    amount: amountSchema,
    payee: payeeSchema.min(1, 'Who was it paid to?'),
    note: noteSchema.default(''),
    categoryId: nullableIdSchema.default(null),
    splits: handPartsSchema.default([]),
  })
  .refine(({ splits, amount }) => splits.length === 0 || splits.reduce((total, split) => total + split.amount, 0) === amount, {
    error: 'The parts must add up to the amount',
    path: ['splits'],
  });

export type HandEntryInput = z.infer<typeof handEntrySchema>;

export const pairSchema = z.object({
  bankTransactionId: idSchema,
  splits: handPartsSchema.optional(),
});

export const pairPendingSchema = z.object({
  accountId: idSchema,
  importId: idSchema,
});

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

export const splitsSchema = z.object({ splits: splitPartsSchema });
