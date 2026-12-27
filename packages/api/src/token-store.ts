import { z } from 'zod';
import { hasText } from '@budget/core';
import { Seal } from './seal.ts';

const tokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  expiresAt: z.number(),
  userId: z.string(),
});

export type OAuthTokens = z.infer<typeof tokensSchema>;

export interface TokenStore {
  load(linkId: string): Promise<OAuthTokens | null>;
  save(linkId: string, tokens: OAuthTokens): Promise<void>;
}

interface TokenRepository {
  getBankToken(linkId: string): Promise<string | null>;
  saveBankToken(linkId: string, encrypted: string): Promise<void>;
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
    const stored = await this.repository.getBankToken(linkId);
    const opened = hasText(stored) ? this.seal.open(stored) : null;
    return opened === null ? null : tokensSchema.parse(JSON.parse(opened));
  }

  public async save(linkId: string, tokens: OAuthTokens): Promise<void> {
    await this.repository.saveBankToken(linkId, this.seal.close(JSON.stringify(tokens)));
  }
}
