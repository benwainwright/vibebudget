import type { CreateAccessTokenInput, AccessToken } from '@budget/core';
import { randomBytes, createHash } from 'node:crypto';
import * as schema from '../db/schema.ts';
import { id } from './shared.ts';
import { asc, eq } from 'drizzle-orm';
import { OWNER_ID } from '../auth.ts';
import { NotFoundError } from '../errors.ts';
import type { Database } from '../db/client.ts';

/** How every access token starts, which tells it from a session token. */
export const ACCESS_TOKEN_PREFIX = 'budget_pat_';

/** Whose budget a token is for. Tokens from before there were other people don't say: they're the first person's. */
export const accessTokenPerson = (token: string): string => token.split('.')[1] ?? OWNER_ID;

const TOKEN_BYTES = 32;

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

const summary = (row: typeof schema.accessTokens.$inferSelect): AccessToken => ({
  id: row.id,
  name: row.name,
  canChange: row.canChange,
  createdAt: new Date(row.createdAt).toISOString(),
  lastUsedAt: row.lastUsedAt && new Date(row.lastUsedAt).toISOString(),
});

/** Tokens for reaching the API from other programs. */
export class AccessTokensStore {
  constructor(private readonly db: Database) {}

  /**
   * Makes a token for `personId`, whose budget this is, which it ends with so
   * the app knows where to look for it. It's only returned now: just its hash is kept.
   */
  async createAccessToken(input: CreateAccessTokenInput, now: Date, personId: string): Promise<AccessToken & { token: string }> {
    const token = `${ACCESS_TOKEN_PREFIX}${randomBytes(TOKEN_BYTES).toString('base64url')}.${personId}`;
    const [row] = await this.db
      .insert(schema.accessTokens)
      .values({ id: id(), name: input.name, canChange: input.canChange, hash: hashOf(token), createdAt: now.toISOString() })
      .returning();
    return { ...summary(row as NonNullable<typeof row>), token };
  }

  async listAccessTokens(): Promise<AccessToken[]> {
    const rows = await this.db
      .select()
      .from(schema.accessTokens)
      .orderBy(asc(schema.accessTokens.createdAt), asc(schema.accessTokens.name));
    return rows.map(summary);
  }

  async deleteAccessToken(tokenId: string): Promise<void> {
    const deleted = await this.db
      .delete(schema.accessTokens)
      .where(eq(schema.accessTokens.id, tokenId))
      .returning({ id: schema.accessTokens.id });
    if (deleted.length === 0) throw new NotFoundError('Access token', tokenId);
  }

  /** The token's details if it's one of ours, noting it was used; null if not. */
  async useAccessToken(token: string, now: Date): Promise<AccessToken | null> {
    const [row] = await this.db
      .update(schema.accessTokens)
      .set({ lastUsedAt: now.toISOString() })
      .where(eq(schema.accessTokens.hash, hashOf(token)))
      .returning();
    return row ? summary(row) : null;
  }
}
