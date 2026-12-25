import { Seal } from './seal.ts';

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  userId: string;
}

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

  constructor(
    private readonly repository: TokenRepository,
    secret: string,
  ) {
    this.seal = new Seal('bank-tokens', secret);
  }

  async load(linkId: string): Promise<OAuthTokens | null> {
    const stored = await this.repository.getBankToken(linkId);
    const opened = stored ? this.seal.open(stored) : null;
    return opened === null ? null : (JSON.parse(opened) as OAuthTokens);
  }

  async save(linkId: string, tokens: OAuthTokens): Promise<void> {
    await this.repository.saveBankToken(linkId, this.seal.close(JSON.stringify(tokens)));
  }
}
