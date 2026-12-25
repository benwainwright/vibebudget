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
      merchant: z.union([z.object({ name: z.string().nullish() }), z.string()]).nullable(),
      counterparty: z.object({ name: z.string().nullish() }).nullable(),
      notes: z.string().nullable(),
      scheme: z.string(),
      metadata: z.record(z.string(), z.unknown()),
    })
    .partial()
    .optional(),
});

export type MonzoWebhookMessage = z.infer<typeof monzoWebhookSchema>;

type MessageData = NonNullable<MonzoWebhookMessage['data']>;

export type AccountMessage = MessageData & { account_id: string };

const TRANSACTION_MESSAGES = ['transaction.created', 'transaction.updated'];

export function transactionIn({ type, data }: MonzoWebhookMessage): AccountMessage | null {
  if (!TRANSACTION_MESSAGES.includes(type) || !data?.account_id) return null;
  return { ...data, account_id: data.account_id };
}

export const isLeftOut = ({ decline_reason, amount }: MessageData): boolean => Boolean(decline_reason) || amount === 0;

export type CompleteMessage = AccountMessage & Required<Pick<MessageData, 'id' | 'created' | 'description' | 'amount'>>;

export const isComplete = (data: AccountMessage): data is CompleteMessage =>
  Boolean(data.id && data.created && data.description) && data.amount !== undefined;

export const loggedDetails = ({ account_id, id, amount, settled }: AccountMessage) => ({
  monzoAccount: account_id,
  transaction: id ?? null,
  amount: amount ?? null,
  settled: Boolean(settled),
});
