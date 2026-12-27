import { z } from 'zod';
import { idSchema } from './fields.ts';
import { tagSchema } from './tags.ts';
import { TRANSACTION_SORTS } from '#src/types.ts';

const MAX_SEARCH_LENGTH = 1000;

const MAX_PAGE_SIZE = 500;

export const SEARCH_TEXT_PARAMETER = 'q';

export const transactionQuerySchema = z.object({
  accountId: idSchema.optional(),
  uncategorised: z.enum(['true', 'false']).optional(),

  tag: tagSchema.optional(),

  potId: idSchema.optional(),

  [SEARCH_TEXT_PARAMETER]: z.string().max(MAX_SEARCH_LENGTH).optional(),

  limit: z
    .string()
    .regex(/^\d+$/, 'Expected a whole number')
    .refine(
      (value) => Number(value) >= 1 && Number(value) <= MAX_PAGE_SIZE,
      `Expected 1 to ${String(MAX_PAGE_SIZE)}`,
    )
    .optional(),
  cursor: idSchema.optional(),

  sort: z.enum(TRANSACTION_SORTS).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});
