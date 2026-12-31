export type { MonzoAccount, MonzoBalance, MonzoPot, MonzoTokenResponse, MonzoTransaction, MonzoWebhook } from './schemas.ts';

export type Fetch = (...request: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>;

export interface MonzoConfig {
  clientId: string;
  clientSecret: string;
  apiUrl?: string | undefined;
  authUrl?: string | undefined;
  fetch?: Fetch;
  now?: () => number;
}
