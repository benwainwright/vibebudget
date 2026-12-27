import { sum, type Minor, hasText, firstDifference } from '@budget/core';
import { claimEach } from './claim-each.ts';
import { SHOWN_PAIR_OPTIONS, sameAccountFirst } from './pair-order.ts';
import {
  type HandEntryInput,
  type Transaction,
  addDays,
  PAIR_PICK_DAYS,
  canPairByItself,
  pairDistance,
  type IsoDate,
  SPLIT_CATEGORY_ID,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { eq, and, isNull, sql, lt, gte, lte } from 'drizzle-orm';
import {
  NEWEST_FIRST,
  toTransaction,
  type TransactionRow,
  STARTING_BALANCE_ID,
  type ImportedTransaction,
} from './shared.ts';
import { BadRequestError } from '#src/errors.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

const FIRST_DAY = '0000-01-01';
const LAST_DAY = '9999-12-31';

interface TypedEntry {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  split: boolean;
}

type BankTransaction = Omit<ImportedTransaction, 'importId'> & { importId: string | null };

const isTransfer = ({
  transferAccountId,
  splits,
}: Pick<HandEntryInput, 'transferAccountId' | 'splits'>): boolean =>
  hasText(transferAccountId) || splits.some((part) => hasText(part.transferAccountId));

const isSettledAs = (typed: TransactionRow, transaction: ImportedTransaction): boolean =>
  typed.pendingImportId === transaction.importId &&
  (typed.categoryId !== SPLIT_CATEGORY_ID || typed.amount === transaction.amount);

const closestTyped = (
  transaction: ImportedTransaction,
  waiting: readonly TransactionRow[],
): TransactionRow | undefined =>
  waiting
    .filter((typed) =>
      canPairByItself({ ...typed, split: typed.categoryId === SPLIT_CATEGORY_ID }, transaction),
    )
    .toSorted(
      (first, second) => pairDistance(first, transaction) - pairDistance(second, transaction),
    )[0];

function asTheBanks(typed: TransactionRow, bank: BankTransaction) {
  const { categoryId = null, categoryByHand = false } = bank;
  return {
    source: 'bank' as const,
    importId: bank.importId,
    date: bank.date,
    amount: bank.amount,
    bankPayee: bank.bankPayee ?? bank.payee,
    memo: typed.memo || bank.memo,
    recurringId: typed.recurringId ?? bank.recurringId ?? null,
    potId: bank.potId ?? null,
    ...(typed.categoryId === null &&
      !hasText(bank.transferAccountId) && { categoryId, categoryByHand }),
    awaitingBank: false,
    pendingImportId: null,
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
    const { splits, ...fields } = entry;
    const account = await this.repository.accounts.getAccount(fields.accountId);
    if (account.bank !== null && isTransfer(entry)) {
      throw new BadRequestError(
        'The bank sends transfers from this account itself. Choose the transfer once it arrives.',
      );
    }
    const isSplit = splits.length > 0;
    const created = await this.repository.transactionEdits.createTransaction({
      ...fields,
      categoryId: isSplit ? null : fields.categoryId,
      memo: '',
      tags: [],
      transferAccountId: isSplit ? null : fields.transferAccountId,
    });
    if (isSplit) {
      await this.repository.splits.splitTransaction(created.id, splits);
    }
    if (account.bank === null) {
      return this.repository.transactions.getTransaction(created.id);
    }
    await this.database
      .update(schema.transactions)
      .set({ awaitingBank: true })
      .where(eq(schema.transactions.id, created.id));
    const match = await this.surelyTheBanks(created.id, { ...fields, split: isSplit });
    if (match) {
      return this.pair({ typedId: created.id, bankId: match.id });
    }
    await this.repository.pendingPairs.pairPendingByItself(fields.accountId);
    return this.repository.transactions.getTransaction(created.id);
  }

  public async awaitingBank(): Promise<Transaction[]> {
    const rows = await this.database
      .select()
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.awaitingBank, true),
          isNull(schema.transactions.pendingImportId),
        ),
      )
      .orderBy(...NEWEST_FIRST);
    return this.repository.splits.withSplits(rows.map((row) => toTransaction(row)));
  }

  public async awaitingRow(typedId: string): Promise<TransactionRow> {
    const typed = await this.repository.transactions.transactionRow(typedId);
    if (!typed.awaitingBank) {
      throw new BadRequestError('That transaction isn’t waiting for the bank’s');
    }
    return typed;
  }

  public async pairOptions(typedId: string): Promise<Transaction[]> {
    const typed = await this.awaitingRow(typedId);
    const options = await this.pairable({
      typedId,
      from: addDays(typed.date, -PAIR_PICK_DAYS),
      to: addDays(typed.date, PAIR_PICK_DAYS),
    });
    return options
      .toSorted((first, second) =>
        firstDifference(
          sameAccountFirst({ typed, first, second }),
          pairDistance(typed, first) - pairDistance(typed, second),
        ),
      )
      .slice(0, SHOWN_PAIR_OPTIONS)
      .map((row) => toTransaction(row));
  }

  public async pair({ typedId, bankId, splits }: PairInput): Promise<Transaction> {
    const typed = await this.awaitingRow(typedId);
    const pairableResult = await this.pairable({ typedId, from: FIRST_DAY, to: LAST_DAY });
    const bank = pairableResult.find((row) => row.id === bankId);
    if (!bank) {
      throw new BadRequestError(
        'That bank transaction can’t be paired: it may be paired already, or go the other way',
      );
    }
    const isSplit = typed.categoryId === SPLIT_CATEGORY_ID;
    const current = await this.repository.transactions.getTransaction(typedId);
    const parts = splits ?? current.splits;
    if (isSplit && sum(parts.map((part) => part.amount)) !== bank.amount) {
      throw new BadRequestError(
        'Change the parts of the split so they add up to the bank’s amount',
      );
    }
    await this.replaceWithTyped(bank, typed);
    if (isSplit) {
      await this.repository.splits.splitTransaction(typedId, parts);
    }
    return this.repository.transactions.getTransaction(typedId);
  }

  public async keepWithoutBank(typedId: string): Promise<Transaction> {
    await this.awaitingRow(typedId);
    await this.database
      .update(schema.transactions)
      .set({ awaitingBank: false, pendingImportId: null })
      .where(eq(schema.transactions.id, typedId));
    return this.repository.transactions.getTransaction(typedId);
  }

  public async claimTypedIn(
    accountId: string,
    imported: readonly ImportedTransaction[],
  ): Promise<ImportedTransaction[]> {
    const { transactions } = schema;
    const waiting = await this.database
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.awaitingBank, true)));
    if (waiting.length === 0 || imported.length === 0) {
      return [...imported];
    }
    const known = await this.repository.imports.knownImports(
      accountId,
      imported.map((transaction) => transaction.importId),
    );
    const { claimed, rest } = claimEach({
      arrived: imported,
      waiting,
      findMatch: (transaction, left) =>
        known.has(transaction.importId)
          ? undefined
          : (left.find((typed) => isSettledAs(typed, transaction)) ??
            closestTyped(transaction, left)),
    });
    for (const { transaction, row } of claimed) {
      await this.database
        .update(transactions)
        .set(asTheBanks(row, transaction))
        .where(eq(transactions.id, row.id));
    }
    return rest;
  }

  private async surelyTheBanks(
    typedId: string,
    typed: TypedEntry,
  ): Promise<TransactionRow | undefined> {
    const candidates = await this.pairable({
      typedId,
      from: typed.date,
      to: addDays(typed.date, PAIR_PICK_DAYS),
    });
    return candidates
      .filter((bank) => bank.accountId === typed.accountId && canPairByItself(typed, bank))
      .toSorted((first, second) => pairDistance(typed, first) - pairDistance(typed, second))[0];
  }

  private async pairable({
    typedId,
    from,
    to,
  }: {
    typedId: string;
    from: IsoDate;
    to: IsoDate;
  }): Promise<TransactionRow[]> {
    const typed = await this.repository.transactions.transactionRow(typedId);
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
    await this.database
      .update(settledPayments)
      .set({ transactionId: typed.id })
      .where(eq(settledPayments.transactionId, bank.id));
    await this.database.delete(transactions).where(eq(transactions.id, bank.id));
    await this.database
      .update(transactions)
      .set({
        ...asTheBanks(typed, bank),
        accountId: bank.accountId,
        note: typed.note || bank.note,
        tags: [...new Set([...typed.tags, ...bank.tags])],
      })
      .where(eq(transactions.id, typed.id));
  }
}
