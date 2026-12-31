import { requirePresent } from '@budget/core';
import { type NewLinkedAccount, createId, type LinkedAccount, toIso, type NewBankLink, type BankLink } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import { eq, and, sql, isNull, or } from 'drizzle-orm';
import type { Account } from '@budget/core';
import { NotFoundError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class BankLinksStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async createLinkedAccount(input: NewLinkedAccount): Promise<string> {
    const [existing] = await this.database
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.externalId, input.externalId));
    if (existing) {
      await this.database
        .update(schema.accounts)
        .set({ bankLinkId: input.bankLinkId, closed: false })
        .where(eq(schema.accounts.id, existing.id));
      return existing.id;
    }
    const accountId = createId();
    await this.database.insert(schema.accounts).values({ id: accountId, type: 'current', ...input });
    return accountId;
  }

  public async dropUnusedLink(linkId: string | null): Promise<void> {
    if (linkId === null) {
      return;
    }
    const [used] = await this.database
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.bankLinkId, linkId))
      .limit(1);
    if (!used) {
      await this.database.delete(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
    }
  }

  public async listLinkedAccounts(): Promise<LinkedAccount[]> {
    const rows = await this.database
      .select({
        id: schema.accounts.id,
        externalId: schema.accounts.externalId,
        bankLinkId: schema.bankLinks.id,
        lastSyncedAt: schema.accounts.lastSyncedAt,
      })
      .from(schema.accounts)
      .innerJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      .where(and(eq(schema.accounts.closed, false), sql`${schema.accounts.externalId} is not null`, isNull(schema.accounts.potOf)));
    return rows.map((row) => ({ ...row, externalId: requirePresent(row.externalId), lastSyncedAt: toIso(row.lastSyncedAt) }));
  }

  public async isLinked(accountId: string): Promise<boolean> {
    const [account] = await this.database
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    return requirePresent(account).bankLinkId !== null;
  }

  public async unlinkAccount(accountId: string): Promise<Account> {
    return this.repository.runAtOnce(({ bankLinks }) => bankLinks.unlinkWithPots(accountId));
  }

  public async markSynced({
    accountId,
    at,
    bankBalance = null,
  }: {
    accountId: string;
    at: string;
    bankBalance?: number | null;
  }): Promise<void> {
    await this.database
      .update(schema.accounts)
      .set({ lastSyncedAt: at, ...(bankBalance !== null && { bankBalance }) })
      .where(eq(schema.accounts.id, accountId));
  }

  public async createBankLink(link: NewBankLink): Promise<BankLink> {
    const [row] = await this.database.insert(schema.bankLinks).values(link).returning();
    return requirePresent(row);
  }

  public async getBankLink(linkId: string): Promise<BankLink> {
    const [row] = await this.database.select().from(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
    if (!row) {
      throw new NotFoundError('Bank link', linkId);
    }
    return row;
  }

  public async updateBankLink(linkId: string, changes: Partial<NewBankLink>): Promise<void> {
    await this.database.update(schema.bankLinks).set(changes).where(eq(schema.bankLinks.id, linkId));
  }

  public async restoreExpiredLink(linkId: string): Promise<void> {
    await this.database
      .update(schema.bankLinks)
      .set({ status: 'linked' })
      .where(and(eq(schema.bankLinks.id, linkId), eq(schema.bankLinks.status, 'expired')));
  }

  public async getBankToken(linkId: string): Promise<string | null> {
    const [row] = await this.database
      .select({ encrypted: schema.bankTokens.encrypted })
      .from(schema.bankTokens)
      .where(eq(schema.bankTokens.bankLinkId, linkId));
    return row?.encrypted ?? null;
  }

  public async saveBankToken(linkId: string, encrypted: string): Promise<void> {
    await this.database
      .insert(schema.bankTokens)
      .values({ bankLinkId: linkId, encrypted })
      .onConflictDoUpdate({ target: schema.bankTokens.bankLinkId, set: { encrypted, updatedAt: sql`now()` } });
  }

  private async unlinkWithPots(accountId: string): Promise<Account> {
    const [account] = await this.database
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    if (!account) {
      throw new NotFoundError('Account', accountId);
    }
    await this.database
      .update(schema.accounts)
      .set({ bankLinkId: null })
      .where(or(eq(schema.accounts.id, accountId), eq(schema.accounts.potOf, accountId)));
    await this.repository.pending.settleAll(accountId);
    const potAccounts = await this.repository.pots.findPotAccounts(accountId);
    for (const pot of potAccounts.values()) {
      await this.repository.pending.settleAll(pot.id);
    }
    await this.dropUnusedLink(account.bankLinkId);
    return this.repository.accounts.getAccount(accountId);
  }
}
