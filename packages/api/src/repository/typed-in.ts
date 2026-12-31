import {
  sum,
  hasText,
  type HandEntryInput,
  type Transaction,
  addDays,
  PAIR_PICK_DAYS,
  type IsoDate,
  SPLIT_CATEGORY_ID,
} from '@budget/core';
import { claimEach } from './claim-each.ts';
import { SHOWN_PAIR_OPTIONS, isSurelyTheSame, compareLikeliestFirst, compareSameAccountThenNearest } from './pair-order.ts';
import * as schema from '#src/db/schema.ts';
import { eq, and, isNull, sql, lt, gte, lte, inArray } from 'drizzle-orm';
import { NEWEST_FIRST, toTransaction, type TransactionRow, STARTING_BALANCE_ID, type ImportedTransaction } from './shared.ts';
import { BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const FIRST_DAY = '0000-01-01';
const LAST_DAY = '9999-12-31';

type BankTransaction = Omit<ImportedTransaction, 'importId'> & { importId: string | null };

const isTransfer = ({ transferAccountId, splits }: Pick<HandEntryInput, 'transferAccountId' | 'splits'>): boolean =>
  hasText(transferAccountId) || splits.some((part) => hasText(part.transferAccountId));

function findClosestTyped(
  transaction: Pick<ImportedTransaction, 'date' | 'amount' | 'payee' | 'transferAccountId'> & { accountId: string },
  waiting: readonly TransactionRow[],
): TransactionRow | undefined {
  const isPotMove = hasText(transaction.transferAccountId);
  return waiting
    .filter((typed) => isSurelyTheSame(typed, transaction) && (typed.accountId === transaction.accountId || !isPotMove))
    .toSorted(compareSameAccountThenNearest(transaction))[0];
}

function buildCategoryFrom(typed: TransactionRow, { categoryId = null, categoryByHand = false, transferAccountId }: BankTransaction) {
  return typed.categoryId === null && !hasText(transferAccountId) ? { categoryId, categoryByHand } : {};
}

function toTheBanks(typed: TransactionRow, bank: BankTransaction) {
  return {
    source: 'bank' as const,
    importId: bank.importId,
    date: bank.date,
    amount: bank.amount,
    bankPayee: bank.bankPayee ?? bank.payee,
    memo: typed.memo || bank.memo,
    recurringId: typed.recurringId ?? bank.recurringId ?? null,
    potId: bank.potId ?? null,
    ...buildCategoryFrom(typed, bank),
    awaitingBank: false,
    pending: bank.pending ?? false,
    unsettled: bank.unsettled ?? false,
    paired: true,
  };
}

interface PairInput {
  typedId: string;
  bankId: string;
  splits?: HandEntryInput['splits'] | undefined;
}

export class TypedInStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async addByHand(entry: HandEntryInput): Promise<Transaction> {
    return this.repository.runAtOnce(({ typedIn }) => typedIn.enterByHand(entry));
  }

  public async listAwaitingBank(): Promise<Transaction[]> {
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(eq(schema.transactions.awaitingBank, true))
      .orderBy(...NEWEST_FIRST);
    return this.repository.splits.withSplits(rows.map((row) => toTransaction(row)));
  }

  public async getAwaitingRow(typedId: string): Promise<TransactionRow> {
    const typed = await this.repository.transactions.getTransactionRow(typedId);
    if (!typed.awaitingBank) {
      throw new BadRequestError('That transaction isn’t waiting for the bank’s');
    }
    return typed;
  }

  public async pairOptions(typedId: string): Promise<Transaction[]> {
    const typed = await this.getAwaitingRow(typedId);
    const options = await this.listPairable({
      typedId,
      from: addDays(typed.date, -PAIR_PICK_DAYS),
      to: addDays(typed.date, PAIR_PICK_DAYS),
    });
    return options
      .toSorted(compareLikeliestFirst(typed))
      .slice(0, SHOWN_PAIR_OPTIONS)
      .map((row) => toTransaction(row));
  }

  public async pair(chosen: PairInput): Promise<Transaction> {
    return this.repository.runAtOnce(({ typedIn }) => typedIn.pairWithBanks(chosen));
  }

  public async keepWithoutBank(typedId: string): Promise<Transaction> {
    await this.getAwaitingRow(typedId);
    await this.database.update(schema.transactions).set({ awaitingBank: false }).where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }

  public async claimTypedIn(accountId: string, imported: readonly ImportedTransaction[]): Promise<ImportedTransaction[]> {
    const { transactions } = schema;
    const waiting = await this.listWaitingNear(accountId);
    if (waiting.length === 0 || imported.length === 0) {
      return [...imported];
    }
    const known = await this.repository.imports.findKnownImports(
      accountId,
      imported.map((transaction) => transaction.importId),
    );
    const { claimed, rest } = claimEach({
      arrived: imported,
      waiting,
      findMatch: (transaction, left) =>
        known.has(transaction.importId) ? undefined : findClosestTyped({ ...transaction, accountId }, left),
    });
    for (const { transaction, row } of claimed) {
      await this.database
        .update(transactions)
        .set({ ...toTheBanks(row, transaction), accountId })
        .where(eq(transactions.id, row.id));
    }
    return rest;
  }

  public async pairIfSure(bankId: string, payee: string): Promise<void> {
    const bank = await this.repository.transactions.getTransactionRow(bankId);
    if (bank.paired || bank.transferId !== null || bank.categoryId === SPLIT_CATEGORY_ID) {
      return;
    }
    const typed = findClosestTyped({ ...bank, payee }, await this.listWaitingNear(bank.accountId));
    if (typed) {
      await this.pair({ typedId: typed.id, bankId });
    }
  }

  private async enterByHand(entry: HandEntryInput): Promise<Transaction> {
    const { splits, ...fields } = entry;
    const account = await this.repository.accounts.getAccount(fields.accountId);
    if (account.bank !== null && isTransfer(entry)) {
      throw new BadRequestError('The bank sends transfers from this account itself. Choose the transfer once it arrives.');
    }
    const isSplit = splits.length > 0;
    const created = await this.repository.transactionEdits.createTransaction({
      ...fields,
      categoryId: isSplit ? null : fields.categoryId,
      memo: '',
      transferAccountId: isSplit ? null : fields.transferAccountId,
    });
    if (isSplit) {
      await this.repository.splits.splitTransaction(created.id, splits);
    }
    if (account.bank === null) {
      return this.repository.transactions.getTransaction(created.id);
    }
    await this.database.update(schema.transactions).set({ awaitingBank: true }).where(eq(schema.transactions.id, created.id));
    const match = await this.findSurelyTheBanks(created.id);
    return match ? this.pairWithBanks({ typedId: created.id, bankId: match.id }) : this.repository.transactions.getTransaction(created.id);
  }

  private async pairWithBanks({ typedId, bankId, splits }: PairInput): Promise<Transaction> {
    const typed = await this.getAwaitingRow(typedId);
    const pairableResult = await this.listPairable({ typedId, from: FIRST_DAY, to: LAST_DAY });
    const bank = pairableResult.find((row) => row.id === bankId);
    if (!bank) {
      throw new BadRequestError('That bank transaction can’t be paired: it may be paired already, or go the other way');
    }
    const isSplit = typed.categoryId === SPLIT_CATEGORY_ID;
    const current = await this.repository.transactions.getTransaction(typedId);
    const parts = splits ?? current.splits;
    if (isSplit && sum(parts.map((part) => part.amount)) !== bank.amount) {
      throw new BadRequestError('Change the parts of the split so they add up to the bank’s amount');
    }
    await this.replaceWithTyped(bank, typed);
    if (isSplit) {
      await this.repository.splits.splitTransaction(typedId, parts);
    }
    return this.repository.transactions.getTransaction(typedId);
  }

  private async listWaitingNear(accountId: string): Promise<TransactionRow[]> {
    const { transactions } = schema;
    const accountIds = await this.repository.pots.listAccountWithItsPots(accountId);
    return this.database
      .select()
      .from(transactions)
      .where(and(inArray(transactions.accountId, accountIds), eq(transactions.awaitingBank, true)));
  }

  private async findSurelyTheBanks(typedId: string): Promise<TransactionRow | undefined> {
    const typed = await this.getAwaitingRow(typedId);
    const accountIds = await this.repository.pots.listAccountWithItsPots(typed.accountId);
    const candidates = await this.listPairable({ typedId, from: typed.date, to: addDays(typed.date, PAIR_PICK_DAYS) });
    return candidates
      .filter((bank) => accountIds.includes(bank.accountId) && isSurelyTheSame(typed, bank))
      .toSorted(compareSameAccountThenNearest(typed))[0];
  }

  private async listPairable({ typedId, from, to }: { typedId: string; from: IsoDate; to: IsoDate }): Promise<TransactionRow[]> {
    const typed = await this.repository.transactions.getTransactionRow(typedId);
    return this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.source, 'bank'),
          eq(schema.transactions.paired, false),
          isNull(schema.transactions.transferId),
          sql`${schema.transactions.importId} is distinct from ${STARTING_BALANCE_ID}`,
          sql`${schema.transactions.categoryId} is distinct from ${SPLIT_CATEGORY_ID}`,
          typed.amount < 0 ? lt(schema.transactions.amount, 0) : gte(schema.transactions.amount, 0),
          gte(schema.transactions.date, from),
          lte(schema.transactions.date, to),
        ),
      );
  }

  private async replaceWithTyped(bank: TransactionRow, typed: TransactionRow): Promise<void> {
    const { transactions, settledPayments } = schema;
    await this.database.update(settledPayments).set({ transactionId: typed.id }).where(eq(settledPayments.transactionId, bank.id));
    await this.database.delete(transactions).where(eq(transactions.id, bank.id));
    await this.database
      .update(transactions)
      .set({
        ...toTheBanks(typed, bank),
        accountId: bank.accountId,
        settledByHand: bank.settledByHand,
        note: typed.note || bank.note,
        tags: [...new Set([...typed.tags, ...bank.tags])],
      })
      .where(eq(transactions.id, typed.id));
  }
}
