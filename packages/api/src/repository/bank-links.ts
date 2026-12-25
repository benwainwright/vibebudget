import { type NewLinkedAccount, id, type LinkedAccount, toIso, type NewBankLink, type BankLink } from './shared.ts';
import * as schema from '../db/schema.ts';
import { eq, and, sql, isNull, or } from 'drizzle-orm';
import type { Account } from '@budget/core';
import { NotFoundError } from '../errors.ts';
import type { Database } from '../db/client.ts';
import type { Repository } from './index.ts';

/** The bank links accounts sync through. */
export class BankLinksStore {
  constructor(
    private readonly db: Database,
    private readonly repository: Repository,
  ) {}

  async createLinkedAccount(input: NewLinkedAccount): Promise<string> {
    const [existing] = await this.db
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.externalId, input.externalId));
    if (existing) {
      await this.db.update(schema.accounts).set({ bankLinkId: input.bankLinkId, closed: false }).where(eq(schema.accounts.id, existing.id));
      return existing.id;
    }
    const accountId = id();
    await this.db.insert(schema.accounts).values({ id: accountId, type: 'current', ...input });
    return accountId;
  }

  /** Forgets a bank link, and its stored access, once no account uses it. */
  async dropUnusedLink(linkId: string | null): Promise<void> {
    if (linkId === null) return;
    const [used] = await this.db
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(eq(schema.accounts.bankLinkId, linkId))
      .limit(1);
    if (!used) await this.db.delete(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
  }

  async linkedAccounts(): Promise<LinkedAccount[]> {
    const rows = await this.db
      .select({
        id: schema.accounts.id,
        externalId: schema.accounts.externalId,
        bankLinkId: schema.bankLinks.id,
        lastSyncedAt: schema.accounts.lastSyncedAt,
      })
      .from(schema.accounts)
      .innerJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      // A pot's account isn't synced by itself: it comes in with the account it belongs to.
      .where(and(eq(schema.accounts.closed, false), sql`${schema.accounts.externalId} is not null`, isNull(schema.accounts.potOf)));
    return rows.map((row) => ({ ...row, lastSyncedAt: toIso(row.lastSyncedAt) })) as LinkedAccount[];
  }

  /**
   * Stops an account syncing with its bank. It stays, with its transactions,
   * as a manual account; linking the same bank account again picks it back up.
   */
  async unlinkAccount(accountId: string): Promise<Account> {
    const [account] = await this.db
      .select({ bankLinkId: schema.accounts.bankLinkId })
      .from(schema.accounts)
      .where(eq(schema.accounts.id, accountId));
    if (!account) throw new NotFoundError('Account', accountId);
    await this.db
      .update(schema.accounts)
      .set({ bankLinkId: null })
      .where(or(eq(schema.accounts.id, accountId), eq(schema.accounts.potOf, accountId)));
    // Without the bank, nothing would ever settle them.
    await this.repository.pending.replacePending(accountId, []);
    for (const pot of (await this.repository.pots.potAccounts(accountId)).values())
      await this.repository.pending.replacePending(pot.id, []);
    await this.dropUnusedLink(account.bankLinkId);
    return this.repository.accounts.getAccount(accountId);
  }

  async markSynced(accountId: string, at: string, bankBalance: number | null = null): Promise<void> {
    await this.db
      .update(schema.accounts)
      .set({ lastSyncedAt: at, ...(bankBalance === null ? {} : { bankBalance }) })
      .where(eq(schema.accounts.id, accountId));
  }

  async createBankLink(link: NewBankLink): Promise<BankLink> {
    const [row] = (await this.db.insert(schema.bankLinks).values(link).returning()) as [BankLink];
    return row;
  }

  async getBankLink(linkId: string): Promise<BankLink> {
    const [row] = await this.db.select().from(schema.bankLinks).where(eq(schema.bankLinks.id, linkId));
    if (!row) throw new NotFoundError('Bank link', linkId);
    return row;
  }

  async updateBankLink(linkId: string, changes: Partial<NewBankLink>): Promise<void> {
    await this.db.update(schema.bankLinks).set(changes).where(eq(schema.bankLinks.id, linkId));
  }

  /** A link's stored (encrypted) OAuth tokens, or null if it has none. */
  async getBankToken(linkId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ encrypted: schema.bankTokens.encrypted })
      .from(schema.bankTokens)
      .where(eq(schema.bankTokens.bankLinkId, linkId));
    return row?.encrypted ?? null;
  }

  async saveBankToken(linkId: string, encrypted: string): Promise<void> {
    await this.db
      .insert(schema.bankTokens)
      .values({ bankLinkId: linkId, encrypted })
      .onConflictDoUpdate({ target: schema.bankTokens.bankLinkId, set: { encrypted, updatedAt: sql`now()` } });
  }
}
