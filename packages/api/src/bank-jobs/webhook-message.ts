import { metadataSchema, named, namedOrId } from '#src/monzo/schemas.ts';
import { hasText } from '@budget/core';
import { z } from 'zod';

export const monzoWebhookSchema = z.object({
  type: z.string(),
  data: z
    .object({
      account_id: z.string(),
      id: z.string(),
      amount: z.number(),
      settled: z.string().nullable(),
      decline_reason: z.string().nullable(),
      created: z.string(),
      description: z.string(),
      merchant: namedOrId.nullable(),
      counterparty: named.nullable(),
      notes: z.string().nullable(),
      scheme: z.string(),
      metadata: metadataSchema,
    })
    .partial()
    .optional(),
});

export type MonzoWebhookMessage = z.infer<typeof monzoWebhookSchema>;

type MessageData = NonNullable<MonzoWebhookMessage['data']>;

export type AccountMessage = MessageData & { account_id: string };

const TRANSACTION_MESSAGES = new Set(['transaction.created', 'transaction.updated']);

export function transactionIn({ type, data }: MonzoWebhookMessage): AccountMessage | null {
  return TRANSACTION_MESSAGES.has(type) && hasText(data?.account_id)
    ? { ...data, account_id: data.account_id }
    : null;
}

export const isLeftOut = ({ decline_reason, amount }: MessageData): boolean =>
  Boolean(decline_reason) || amount === 0;

type Known = 'id' | 'created' | 'description' | 'amount';

export type CompleteMessage = Omit<AccountMessage, Known> & {
  [Name in Known]: NonNullable<MessageData[Name]>;
};

export const isComplete = (data: AccountMessage): data is CompleteMessage =>
  hasText(data.id) &&
  hasText(data.created) &&
  hasText(data.description) &&
  data.amount !== undefined;

export const loggedDetails = ({ account_id, id, amount, settled }: AccountMessage) => ({
  monzoAccount: account_id,
  transaction: id ?? null,
  amount: amount ?? null,
  settled: Boolean(settled),
});
