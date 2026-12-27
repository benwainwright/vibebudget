import { z } from 'zod';
import { isMonth, isIsoDate } from '#src/month.ts';
import { TRANSFER_CATEGORY_ID } from '#src/types.ts';

export const MAX_NAME_LENGTH = 100;

const MAX_NOTE_LENGTH = 2000;

export const MAX_PAYEE_LENGTH = 200;

const MAX_MEMO_LENGTH = 500;

export const MAX_SPLIT_PARTS = 20;

export const MAX_LISTED_IDS = 500;

export const monthSchema = z.string().refine(isMonth, 'Expected a month in the form YYYY-MM').describe('A month as YYYY-MM');

export const isoDateSchema = z.string().refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD').describe('A date as YYYY-MM-DD');

const MAX_AMOUNT = 2_147_483_647;

const TOO_MUCH = 'Amounts can’t be over £21 million';

export const amountSchema = z
  .number()
  .int()
  .min(-MAX_AMOUNT, TOO_MUCH)
  .max(MAX_AMOUNT, TOO_MUCH)
  .describe('Whole pence, so £12.50 is 1250; money going out is negative');

export const idSchema = z.string().min(1);

export const nullableIdSchema = idSchema.nullable();

export const nameSchema = z.string().trim().min(1, 'Give it a name').max(MAX_NAME_LENGTH);

export const TRANSFER_NEEDS_ACCOUNT = 'Choose the account a transfer goes to or comes from';

export const NOTHING_TO_CHANGE = 'Say what to change';

export const isChanging = (changes: object) => Object.keys(changes).length > 0;

export const hasTransferAccount = (value: { categoryId?: string | null; transferAccountId?: string | null }) =>
  value.categoryId !== TRANSFER_CATEGORY_ID || Boolean(value.transferAccountId);

export const payeeSchema = z.string().trim().max(MAX_PAYEE_LENGTH);

export const memoSchema = z.string().trim().max(MAX_MEMO_LENGTH);

export const noteSchema = z.string().trim().max(MAX_NOTE_LENGTH);

export const NEEDS_TWO_PARTS = 'Split across at least two categories';
