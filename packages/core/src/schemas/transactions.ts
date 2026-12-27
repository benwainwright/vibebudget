import { hasText } from '#src/text.ts';
import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  amountSchema,
  payeeSchema,
  memoSchema,
  noteSchema,
  nullableIdSchema,
  hasTransferAccount,
  TRANSFER_NEEDS_ACCOUNT,
} from './fields.ts';
import { tagsSchema } from './tags.ts';
import { TRANSFER_CATEGORY_ID } from '#src/types.ts';

export const MAX_BULK_TRANSACTIONS = 2000;

export const newTransactionSchema = z
  .object({
    accountId: idSchema,
    date: isoDateSchema,
    amount: amountSchema,
    payee: payeeSchema.default(''),
    memo: memoSchema.default(''),
    note: noteSchema.default(''),
    tags: tagsSchema.default([]),
    categoryId: nullableIdSchema.default(null),

    transferAccountId: nullableIdSchema.default(null),
  })
  .refine(hasTransferAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] });

const changeableSchema = z.object({
  date: isoDateSchema.optional(),
  amount: amountSchema.optional(),
  payee: payeeSchema.optional(),
  memo: memoSchema.optional(),
  note: noteSchema.optional(),
  tags: tagsSchema.optional(),
  categoryId: nullableIdSchema.optional(),

  transferAccountId: nullableIdSchema.optional(),
});

export const updateTransactionSchema = changeableSchema.extend({
  was: changeableSchema.optional().describe('What the changed details were when last seen. If any has changed since, nothing is saved.'),
});

const idsSchema = z.array(idSchema).min(1, 'Choose some transactions').max(MAX_BULK_TRANSACTIONS);

export const bulkEditSchema = z.object({
  ids: idsSchema,
  categoryId: nullableIdSchema.optional(),
  transferAccountId: nullableIdSchema.optional(),
  payee: payeeSchema.min(1, 'Give the payee a name').optional(),
  memo: memoSchema.optional(),
  addTags: tagsSchema.optional(),
  removeTags: tagsSchema.optional(),
});

export type BulkEditInput = z.infer<typeof bulkEditSchema>;

export const bulkDeleteSchema = z.object({ ids: idsSchema });

export interface BulkResult {
  changed: number;
  skipped: { id: string; reason: string }[];
}

export type CreateTransactionInput = z.infer<typeof newTransactionSchema>;

export type UpdateTransactionInput = z.infer<typeof changeableSchema>;

export const pendingCategorySchema = z
  .object({ categoryId: nullableIdSchema, transferAccountId: nullableIdSchema })
  .refine(
    ({ categoryId, transferAccountId }) => !hasText(transferAccountId) || categoryId === TRANSFER_CATEGORY_ID,
    'A transfer needs the transfer category',
  );
