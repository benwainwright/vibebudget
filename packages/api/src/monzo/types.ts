export interface MonzoConfig {
  clientId: string;
  clientSecret: string;
  apiUrl?: string | undefined;
  authUrl?: string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface MonzoTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: string;
}

export interface MonzoAccount {
  id: string;
  description: string;
  created: string;
  closed?: boolean;
  type?: string;
  currency?: string;
  account_number?: string;
}

export interface MonzoTransaction {
  id: string;
  created: string;
  amount: number;
  currency: string;
  description: string;
  merchant?: string | { name?: string | null } | null;
  counterparty?: { name?: string | null } | null;
  notes?: string | null;
  settled?: string | null | undefined;
  scheme?: string | undefined;
  decline_reason?: string | null;
  metadata?: Record<string, string> | null;
}

export interface MonzoBalance {
  balance: number;
  total_balance?: number;
  currency: string;
}

export interface MonzoPot {
  id: string;
  name: string;
  balance: number;
  currency: string;
  deleted: boolean;
}

export interface MonzoWebhook {
  id: string;
  account_id: string;
  url: string;
}
