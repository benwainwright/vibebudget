import { type AccountRow, type BankLink, toIso, ON_BOOKS, createId } from './shared.ts';
import {
  requirePresent,
  type Account,
  type CreateAccountInput,
  INCOME_CATEGORY_ID,
  type UpdateAccountInput,
  TRANSFER_CATEGORY_ID,
  hasText,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { sql, eq, asc, and, gte, isNull, ne } from 'drizzle-orm';
import { NotFoundError, BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

type LinkedBank = NonNullable<Account['bank']>;

const toLinkedBank = (account: AccountRow, link: BankLink): LinkedBank => ({
  status: link.status === 'expired' ? 'expired' : 'linked',
  lastSyncedAt: toIso(account.lastSyncedAt),
  accessExpiresAt: toIso(link.accessExpiresAt),
});

interface AccountUpdate {
  changes: UpdateAccountInput;
  today: string;
}

interface AccountParts {
  row: AccountRow;
  link: BankLink | null;
  withdrawalsFrom: string | null;
  balance: number;
}

const toAccount = ({ row, link, withdrawalsFrom, balance }: AccountParts): Account => ({
  id: row.id,
  name: row.name,
  type: row.type,
  onBudget: row.onBudget,
  closed: row.closed,
  hidden: row.hidden,
  currency: row.currency,
  balance,
  bankBalance: row.bankBalance,
  lastSyncedAt: toIso(row.lastSyncedAt),
  pot: hasText(row.potOf) ? { accountId: row.potOf, potId: requirePresent(row.externalId), spentOn: row.spentOn } : null,
  withdrawalsFrom,
  bank: link && toLinkedBank(row, link),
});

export class AccountsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listAccounts(): Promise<Account[]> {
    const rows = await this.database
      .select({
        account: schema.accounts,
        link: schema.bankLinks,
        withdrawalsFrom: schema.withdrawalCategories.categoryId,
        balance: sql<string>`coalesce((select sum(${schema.transactions.amount}) from ${schema.transactions} where ${schema.transactions.accountId} = ${schema.accounts.id} and not ${schema.transactions.awaitingBank}), 0)`,
      })
      .from(schema.accounts)
      .leftJoin(schema.bankLinks, eq(schema.accounts.bankLinkId, schema.bankLinks.id))
      .leftJoin(
        schema.withdrawalCategories,
        and(eq(schema.withdrawalCategories.accountId, schema.accounts.id), isNull(schema.withdrawalCategories.untilMonth)),
      )
      .orderBy(asc(schema.accounts.createdAt), asc(schema.accounts.name));
    return rows.map(({ account, link, withdrawalsFrom, balance }) =>
      toAccount({ row: account, link, withdrawalsFrom, balance: Number(balance) }),
    );
  }

  public async listBudgetChangesSince(from: string): Promise<{ date: string; amount: number }[]> {
    const rows = await this.database
      .select({ date: schema.transactions.date, amount: sql<string>`sum(${schema.transactions.amount})` })
      .from(schema.transactions)
      .innerJoin(schema.accounts, eq(schema.transactions.accountId, schema.accounts.id))
      .where(
        and(
          ON_BOOKS,
          eq(schema.accounts.onBudget, true),
          ne(schema.accounts.type, 'cash'),
          eq(schema.accounts.closed, false),
          gte(schema.transactions.date, from),
        ),
      )
      .groupBy(schema.transactions.date)
      .orderBy(asc(schema.transactions.date));
    return rows.map((row) => ({ date: row.date, amount: Number(row.amount) }));
  }

  public async getAccount(accountId: string): Promise<Account> {
    const accounts = await this.listAccounts();
    const account = accounts.find((candidate) => candidate.id === accountId);
    if (!account) {
      throw new NotFoundError('Account', accountId);
    }
    return account;
  }

  public async requireTransferAccount(fromAccountId: string, toAccountId: string): Promise<void> {
    if (toAccountId === fromAccountId) {
      throw new BadRequestError('A transfer needs two different accounts');
    }
    await this.getAccount(toAccountId);
  }

  public async createAccount(input: CreateAccountInput, today: string): Promise<Account> {
    return this.repository.runAtOnce(({ accounts }) => accounts.insertAccount(input, today));
  }

  public async updateAccount(accountId: string, update: AccountUpdate): Promise<Account> {
    return this.repository.runAtOnce(({ accounts }) => accounts.changeAccount(accountId, update));
  }

  public async deleteAccount(accountId: string): Promise<void> {
    await this.repository.runAtOnce(({ accounts }) => accounts.removeAccount(accountId));
  }

  public async findFirstDate(accountId: string, otherwise: string): Promise<string> {
    const [earliest] = await this.database
      .select({ date: schema.transactions.date })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.accountId, accountId), ON_BOOKS))
      .orderBy(asc(schema.transactions.date))
      .limit(1);
    return earliest?.date ?? otherwise;
  }

  public async reconcileAccount(accountId: string, today: string): Promise<Account> {
    return this.repository.runAtOnce(({ accounts }) => accounts.adjustToBank(accountId, today));
  }

  private async insertAccount(input: CreateAccountInput, today: string): Promise<Account> {
    await this.repository.withdrawals.requireSuitable(input);
    const accountId = createId();
    await this.database.insert(schema.accounts).values({
      id: accountId,
      name: input.name,
      type: input.type,
      onBudget: input.onBudget,
      currency: input.currency,
    });
    await this.repository.withdrawals.takeFrom({ accountId, withdrawalsFrom: input.withdrawalsFrom, today });
    if (input.startingBalance !== 0) {
      await this.database.insert(schema.transactions).values({
        id: createId(),
        accountId,
        date: input.startingDate ?? today,
        amount: input.startingBalance,
        payee: 'Starting balance',
        categoryId: INCOME_CATEGORY_ID,
        source: 'manual',
      });
    }
    return this.getAccount(accountId);
  }

  private async changeAccount(accountId: string, { changes, today }: AccountUpdate): Promise<Account> {
    const before = await this.getAccount(accountId);
    if (changes.onBudget === true && (await this.repository.transfers.findTransferCategory(accountId)) !== TRANSFER_CATEGORY_ID) {
      throw new BadRequestError('Money put in this pot counts as spent, so it can’t be in the budget too');
    }
    const { type = before.type, withdrawalsFrom = type === 'cash' ? before.withdrawalsFrom : null, ...columns } = changes;
    await this.repository.withdrawals.requireSuitable({ type, withdrawalsFrom });
    await this.database
      .update(schema.accounts)
      .set({ type, ...columns })
      .where(eq(schema.accounts.id, accountId));
    if (withdrawalsFrom !== before.withdrawalsFrom) {
      await this.repository.withdrawals.takeFrom({ accountId, withdrawalsFrom, today });
    }
    return this.getAccount(accountId);
  }

  private async removeAccount(accountId: string): Promise<void> {
    const potAccounts = await this.repository.pots.findPotAccounts(accountId);
    for (const pot of potAccounts.values()) {
      await this.removeAccount(pot.id);
    }
    await this.forgetTransfersTo(accountId);
    await this.database.delete(schema.rules).where(eq(schema.rules.transferAccountId, accountId));
    const [deleted] = await this.database
      .delete(schema.accounts)
      .where(eq(schema.accounts.id, accountId))
      .returning({ bankLinkId: schema.accounts.bankLinkId });
    if (!deleted) {
      throw new NotFoundError('Account', accountId);
    }
    await this.repository.bankLinks.dropUnusedLink(deleted.bankLinkId);
  }

  private async adjustToBank(accountId: string, today: string): Promise<Account> {
    const account = await this.getAccount(accountId);
    if (account.bankBalance === null) {
      throw new BadRequestError('The bank hasn’t reported a balance for this account');
    }
    const difference = account.bankBalance - account.balance;
    if (difference !== 0) {
      await this.database.insert(schema.transactions).values({
        id: createId(),
        accountId,
        date: today,
        amount: difference,
        payee: 'Balance adjustment',
        memo: 'To match the bank',
        categoryId: INCOME_CATEGORY_ID,
        source: 'manual',
      });
    }
    return this.getAccount(accountId);
  }

  private async forgetTransfersTo(accountId: string): Promise<void> {
    const { transactions, transactionSplits } = schema;
    await this.database
      .update(transactions)
      .set({ categoryId: null, categoryByHand: false, transferAccountId: null, transferId: null })
      .where(eq(transactions.transferAccountId, accountId));
    const split = await this.database
      .selectDistinct({ id: transactionSplits.transactionId })
      .from(transactionSplits)
      .where(eq(transactionSplits.transferAccountId, accountId));
    for (const row of split) {
      await this.repository.splits.undoSplit(row.id);
    }
  }
}
