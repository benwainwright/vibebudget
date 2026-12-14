import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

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
  private readonly key: Buffer;

  constructor(
    private readonly repository: TokenRepository,
    secret: string,
  ) {
    this.key = createHash('sha256').update(`bank-tokens:${secret}`).digest();
  }

  async load(linkId: string): Promise<OAuthTokens | null> {
    const stored = await this.repository.getBankToken(linkId);
    if (!stored) return null;
    try {
      const [iv, tag, data] = stored.split('.').map((part) => Buffer.from(part, 'base64url')) as [Buffer, Buffer, Buffer];
      const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')) as OAuthTokens;
    } catch {
      return null;
    }
  }

  async save(linkId: string, tokens: OAuthTokens): Promise<void> {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(JSON.stringify(tokens), 'utf8'), cipher.final()]);
    const encrypted = [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.');
    await this.repository.saveBankToken(linkId, encrypted);
  }
}
