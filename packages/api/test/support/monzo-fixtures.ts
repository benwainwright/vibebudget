import type { MonzoTransaction } from '#src/monzo/types.ts';
import type { OAuthTokens, TokenStore } from '#src/token-store.ts';
import { NOW } from './now.ts';

export const tx = (overrides: Partial<MonzoTransaction> = {}): MonzoTransaction => ({
  id: 'tx_1',
  created: '2026-12-10T09:30:00.000Z',
  amount: -1250,
  currency: 'GBP',
  description: 'SHOP 123 LONDON',
  settled: '2026-12-11T00:00:00.000Z',
  ...overrides,
});

export function memoryStore(initial: Record<string, OAuthTokens> = {}): TokenStore & { data: Map<string, OAuthTokens> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    load: (linkId) => Promise.resolve(data.get(linkId) ?? null),
    save: (linkId, tokens) => {
      data.set(linkId, tokens);

      return Promise.resolve();
    },
    renewInTurn: (_linkId, renew) => renew(),
  };
}

export const tokens = (overrides: Partial<OAuthTokens> = {}): OAuthTokens => ({
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: NOW.getTime() + 3_600_000,
  userId: 'user_1',
  ...overrides,
});

export const now = () => NOW.getTime();
