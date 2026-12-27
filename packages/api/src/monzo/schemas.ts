import { z } from 'zod';

export const named = z.object({ name: z.string().nullish() });
export const namedOrId = named.or(z.string());
export const metadataSchema = z.record(z.string(), z.unknown());

export const tokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
  user_id: z.string(),
});

const accountSchema = z.object({
  id: z.string(),
  description: z.string().nullish(),
  created: z.string().nullish(),
  closed: z.boolean().nullish(),
  type: z.string().nullish(),
  currency: z.string().nullish(),
  account_number: z.string().nullish(),
});

export const accountsSchema = z.object({ accounts: z.array(accountSchema) });

const transactionSchema = z.object({
  id: z.string(),
  created: z.string(),
  amount: z.number(),
  description: z.string(),
  currency: z.string().nullish(),
  merchant: namedOrId.nullish(),
  counterparty: named.nullish(),
  notes: z.string().nullish(),
  settled: z.string().nullish(),
  scheme: z.string().nullish(),
  decline_reason: z.string().nullish(),
  metadata: metadataSchema.nullish(),
});

export const transactionsSchema = z.object({ transactions: z.array(transactionSchema) });

export const balanceSchema = z.object({ balance: z.number(), currency: z.string().nullish() });

const potSchema = z.object({
  id: z.string(),
  name: z.string(),
  balance: z.number(),
  currency: z.string().nullish(),
  deleted: z.boolean().default(false),
});

export const potsSchema = z.object({ pots: z.array(potSchema) });

const webhookSchema = z.object({
  id: z.string(),
  account_id: z.string().nullish(),
  url: z.string(),
});

export const webhooksSchema = z.object({ webhooks: z.array(webhookSchema) });

export type MonzoTokenResponse = z.infer<typeof tokenSchema>;
export type MonzoAccount = z.infer<typeof accountSchema>;
export type MonzoTransaction = z.infer<typeof transactionSchema>;
export type MonzoBalance = z.infer<typeof balanceSchema>;
export type MonzoPot = z.infer<typeof potSchema>;
export type MonzoWebhook = z.infer<typeof webhookSchema>;
