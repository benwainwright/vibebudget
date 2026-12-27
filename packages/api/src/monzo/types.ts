export type {
  MonzoAccount,
  MonzoBalance,
  MonzoPot,
  MonzoTokenResponse,
  MonzoTransaction,
  MonzoWebhook,
} from './schemas.ts';

export interface MonzoConfig {
  clientId: string;
  clientSecret: string;
  apiUrl?: string | undefined;
  authUrl?: string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
}
