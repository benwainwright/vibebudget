import { required, hasText, type CreateAccessTokenInput, type AccessToken } from '@budget/core';
import { randomBytes, createHash } from 'node:crypto';
import * as schema from '#src/db/schema.ts';
import { id } from './shared.ts';
import { asc, eq } from 'drizzle-orm';
import { OWNER_ID } from '#src/auth.ts';
import { NotFoundError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';

export const ACCESS_TOKEN_PREFIX = 'budget_pat_';

export const accessTokenPerson = (token: string): string => token.split('.', 2)[1] ?? OWNER_ID;

const TOKEN_BYTES = 32;

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

const summary = (row: typeof schema.accessTokens.$inferSelect): AccessToken => ({
  id: row.id,
  name: row.name,
  canChange: row.canChange,
  createdAt: new Date(row.createdAt).toISOString(),
  lastUsedAt: hasText(row.lastUsedAt) ? new Date(row.lastUsedAt).toISOString() : null,
});

interface CreateAccessTokenInput2 {
  input: CreateAccessTokenInput;
  now: Date;
  personId: string;
}

interface CreateOnceInput extends CreateAccessTokenInput2 {
  tokenId: string;
}

type NewAccessToken = AccessToken & { token: string };

export class AccessTokensStore {
  public constructor(private readonly database: Database) {}

  public async createAccessToken(input: CreateAccessTokenInput2): Promise<NewAccessToken> {
    return required(await this.createAccessTokenOnce({ ...input, tokenId: id() }));
  }

  public async createAccessTokenOnce({
    input,
    now,
    personId,
    tokenId,
  }: CreateOnceInput): Promise<NewAccessToken | null> {
    const token = `${ACCESS_TOKEN_PREFIX}${randomBytes(TOKEN_BYTES).toString('base64url')}.${personId}`;
    const [row] = await this.database
      .insert(schema.accessTokens)
      .values({
        id: tokenId,
        name: input.name,
        canChange: input.canChange,
        hash: hashOf(token),
        createdAt: now.toISOString(),
      })
      .onConflictDoNothing()
      .returning();
    return row ? { ...summary(row), token } : null;
  }

  public async listAccessTokens(): Promise<AccessToken[]> {
    const rows = await this.database
      .select()
      .from(schema.accessTokens)
      .orderBy(asc(schema.accessTokens.createdAt), asc(schema.accessTokens.name));
    return rows.map((row) => summary(row));
  }

  public async deleteAccessToken(tokenId: string): Promise<void> {
    const deleted = await this.database
      .delete(schema.accessTokens)
      .where(eq(schema.accessTokens.id, tokenId))
      .returning({ id: schema.accessTokens.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Access token', tokenId);
    }
  }

  public async useAccessToken(token: string, now: Date): Promise<AccessToken | null> {
    const [row] = await this.database
      .update(schema.accessTokens)
      .set({ lastUsedAt: now.toISOString() })
      .where(eq(schema.accessTokens.hash, hashOf(token)))
      .returning();
    return row ? summary(row) : null;
  }
}
