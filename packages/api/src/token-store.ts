import { z } from 'zod';
import { hasText } from '@budget/core';
import { withLock, type LockKeeper, type LockTimes } from './lock.ts';
import type { BankLinksStore } from './repository/bank-links.ts';
import { Seal } from './seal.ts';

const RENEWAL_LOCK: LockTimes = { holdMs: 60_000, waitMs: 65_000, pollMs: 200 };

const tokensSchema = z.object({ accessToken: z.string(), refreshToken: z.string(), expiresAt: z.number(), userId: z.string() });

export type OAuthTokens = z.infer<typeof tokensSchema>;

export interface TokenStore {
  load(linkId: string): Promise<OAuthTokens | null>;
  save(linkId: string, tokens: OAuthTokens): Promise<void>;
  renewInTurn<Value>(linkId: string, renew: () => Promise<Value>): Promise<Value>;
}

interface TokenRepository extends LockKeeper {
  bankLinks: Pick<BankLinksStore, 'getBankToken' | 'saveBankToken'>;
}

export class EncryptedTokenStore implements TokenStore {
  private readonly seal: Seal;

  public constructor(
    private readonly repository: TokenRepository,
    secret: string,
  ) {
    this.seal = new Seal('bank-tokens', secret);
  }

  public async load(linkId: string): Promise<OAuthTokens | null> {
    const stored = await this.repository.bankLinks.getBankToken(linkId);
    const opened = hasText(stored) ? this.seal.open(stored) : null;
    return opened === null ? null : tokensSchema.parse(JSON.parse(opened));
  }

  public async save(linkId: string, tokens: OAuthTokens): Promise<void> {
    await this.repository.bankLinks.saveBankToken(linkId, this.seal.close(JSON.stringify(tokens)));
  }

  public async renewInTurn<Value>(linkId: string, renew: () => Promise<Value>): Promise<Value> {
    return withLock({
      repository: this.repository,
      key: `monzoRenewalLock:${linkId}`,
      times: RENEWAL_LOCK,
      now: () => new Date(),
      work: renew,
      busy: () => {
        throw new Error('Monzo access is still being renewed. Try again in a minute.');
      },
    });
  }
}
