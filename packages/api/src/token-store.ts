import { Seal } from './seal.ts';

/** OAuth tokens for one bank link. */
export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  /** When the access token expires, in milliseconds since the epoch. */
  expiresAt: number;
  /** The provider's id for the user who approved access. */
  userId: string;
}

export interface TokenStore {
  /** The link's tokens, or null if there are none (or they can no longer be read). */
  load(linkId: string): Promise<OAuthTokens | null>;
  save(linkId: string, tokens: OAuthTokens): Promise<void>;
}

interface TokenRepository {
  getBankToken(linkId: string): Promise<string | null>;
  saveBankToken(linkId: string, encrypted: string): Promise<void>;
}

/**
 * Keeps OAuth tokens in the database encrypted with AES-256-GCM, using a key
 * derived from AUTH_SECRET, so a copy of the database alone can't read your
 * bank. Changing AUTH_SECRET makes stored tokens unreadable: the affected
 * banks then ask to be reconnected.
 */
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
