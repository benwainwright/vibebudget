import { INCOME_CATEGORY_ID, sum, toIsoDate, type IsoDate, type Minor } from '@budget/core';
import type { Automation } from '../automation/index.ts';
import { POT_TRANSFER_PAYEE } from '../monzo/mapping.ts';
import type { AccountReading } from '../monzo/provider.ts';
import {
  STARTING_BALANCE_ID,
  type ImportedTransaction,
  type LinkedAccount,
  type PotAccountRow,
  type Repository,
} from '../repository/index.ts';
import { incomeIn, incomeResult } from './income.ts';
import type { LinkedMonzo } from './linked-monzo.ts';
import { logDifferences } from './log-differences.ts';
import { daysBefore, earliestOf, OVERLAP_DAYS, POT_HISTORY_DAYS, quickSyncFrom } from './look-back.ts';
import type { PotAccounts } from './pot-accounts.ts';
import { fromPotId, POT_PAYMENT_DAYS, potMoves, type PotAccount } from './pot-moves.ts';
import type { PotPaymentsImport } from './pot-payments.ts';
import type { BankPot, SyncOptions, SyncResult } from './types.ts';

/** What a sync knows before it reads the account's transactions. */
interface SyncPlan {
  account: LinkedAccount;
  /** The account's pots at the bank. */
  pots: BankPot[];
  /** The pots the app already had. */
  known: Map<string, PotAccountRow>;
  oldestPending: Map<string, IsoDate>;
  firstSync: boolean;
  quick: boolean;
  /** Where to read from; undefined for everything. */
  dateFrom: IsoDate | undefined;
}

/** Imports new transactions for one linked account, and its pots'. */
export class AccountSync {
  constructor(
    private readonly repository: Repository,
    private readonly linked: LinkedMonzo,
    private readonly automation: Automation,
    private readonly potAccounts: PotAccounts,
    private readonly potPayments: PotPaymentsImport,
    private readonly now: () => Date,
  ) {}

  async sync(accountId: string, options: SyncOptions): Promise<SyncResult> {
    const plan = await this.plan(accountId, options);
    const { account, pots, firstSync, dateFrom } = plan;
    const monzo = this.linked.require();
    const reading = await this.linked.ask(account.bankLinkId, () => monzo.read(account.externalId, dateFrom, account.bankLinkId));
    const potAccounts = await this.potAccounts.save(account, pots, reading.transactions);
    const booked = await this.toBook(plan, reading, potAccounts);
    const added = new Set(await this.repository.imports.importNew(accountId, booked));
    if (dateFrom) await logDifferences(this.repository, accountId, dateFrom, { booked, balance: reading.balance });
    // The bank's balance has pending payments added back, as they aren't in
    // the ledger until they settle. One that is already, settled by hand or
    // filled in from an export, mustn't be counted twice.
    const balance = reading.balance + (await this.alreadyBooked(accountId, reading.pending));
    // Rules, scheduled transactions and payee memory apply to them as they will once they settle.
    await this.repository.pending.replacePending(accountId, await this.automation.forImport(accountId, reading.pending));
    await this.potPayments.rememberBankAccounts(reading.transactions);
    const paid = await this.potPayments.import({ ...plan, pots: plan.known });
    await this.balancePots(plan, potAccounts, reading.balance);
    await this.markSynced(plan, potAccounts, balance, paid.owed);
    // A first sync brings in history, not new income.
    const income = firstSync ? [] : await incomeIn(this.repository, booked, added);
    return { accountId, imported: added.size + paid.imported, ...incomeResult(income) };
  }

  private async plan(accountId: string, { full = false }: SyncOptions): Promise<SyncPlan> {
    const account = await this.linked.account(accountId);
    const monzo = this.linked.require();
    const pots = await this.linked.ask(account.bankLinkId, () => monzo.allPots(account.externalId, account.bankLinkId));
    const known = await this.repository.pots.potAccounts(accountId);
    const oldestPending = await this.repository.pending.oldestPending();
    // A pot new to the app brings in as much of its history as the bank still shares.
    const newPot = pots.some((pot) => !pot.deleted && !known.has(pot.id));
    const firstSync = account.lastSyncedAt === null;
    const quick = !full && !firstSync && !newPot;
    const usualFrom = this.usualFrom(account, quick, oldestPending.get(accountId));
    const dateFrom = usualFrom && newPot ? earliestOf(usualFrom, daysBefore(this.now().toISOString(), POT_HISTORY_DAYS)) : usualFrom;
    return { account, pots, known, oldestPending, firstSync, quick, dateFrom };
  }

  private usualFrom({ lastSyncedAt }: LinkedAccount, quick: boolean, oldestPending: IsoDate | undefined): IsoDate | undefined {
    if (lastSyncedAt === null) return undefined;
    return quick ? quickSyncFrom(lastSyncedAt, oldestPending) : daysBefore(lastSyncedAt, OVERLAP_DAYS);
  }

  /** The bank's settled transactions, categorised, as they go in the ledger. */
  private async toBook(
    plan: SyncPlan,
    { transactions, balance }: AccountReading,
    potAccounts: ReadonlyMap<string, PotAccount>,
  ): Promise<ImportedTransaction[]> {
    const accountId = plan.account.id;
    const moves = await this.movesThroughPots(plan, transactions, potAccounts);
    // Rules and recurring transactions first, then the category last used for the payee.
    const others = await this.automation.forImport(
      accountId,
      transactions.filter((transaction) => !transaction.potTransfer),
    );
    const booked = [...others, ...moves];
    const opening = plan.firstSync ? this.startingBalance(booked, balance) : [];
    // A category chosen while a payment was pending goes with it when it settles.
    const chosen = await this.repository.pending.pendingChoices(accountId);
    return [...booked, ...opening].map((transaction) => ({ ...transaction, ...chosen.get(transaction.importId) }));
  }

  private async movesThroughPots(
    { account, quick, dateFrom }: SyncPlan,
    fetched: readonly ImportedTransaction[],
    pots: ReadonlyMap<string, PotAccount>,
  ): Promise<ImportedTransaction[]> {
    const bills = fetched.filter((transaction) => transaction.potId && !transaction.potTransfer);
    const covered = await this.repository.imports.knownImports(
      account.id,
      bills.map((bill) => fromPotId(bill.importId)),
    );
    // The move that paid a bill from the first few days listed may be from before them, so those bills don't get one made.
    const billsFrom = quick ? daysBefore(dateFrom as string, -POT_PAYMENT_DAYS) : '';
    return potMoves({ fetched, pots, covered, billsFrom });
  }

  /**
   * What was in the account before the imported history began, so the balance
   * matches the bank and that money becomes Ready to Assign.
   */
  private startingBalance(booked: readonly ImportedTransaction[], balance: Minor): ImportedTransaction[] {
    const amount = balance - sum(booked.map((transaction) => transaction.amount));
    if (amount === 0) return [];
    const date = booked.map((transaction) => transaction.date).sort()[0] ?? toIsoDate(this.now());
    const about = { payee: 'Starting balance', memo: '', categoryId: INCOME_CATEGORY_ID, recurringId: null };
    return [{ importId: STARTING_BALANCE_ID, date, amount, ...about }];
  }

  /** How much of what the bank has pending is in the ledger already. */
  private async alreadyBooked(accountId: string, pending: readonly ImportedTransaction[]): Promise<Minor> {
    const spent = pending.filter((payment) => payment.amount < 0);
    const inLedger = await this.repository.imports.knownImports(
      accountId,
      spent.map((payment) => payment.importId),
    );
    return sum(spent.filter((payment) => inLedger.has(payment.importId)).map((payment) => payment.amount));
  }

  /** Opens new pots, and keeps the account's starting balance right. */
  private async balancePots({ account, pots, firstSync }: SyncPlan, potAccounts: ReadonlyMap<string, PotAccount>, bankBalance: Minor) {
    const openings = await this.potAccounts.open(account.id, pots, potAccounts);
    if (!firstSync) await this.removeRetired(account, bankBalance);
    // A new account's starting balance counted the money in its pots, which their opening moves have taken out.
    else if (openings !== 0) await this.repository.statements.adjustStartingBalance(account.id, openings, toIsoDate(this.now()));
  }

  /**
   * Removes the pot moves an earlier version imported as payments, which are
   * now transfers, then corrects the starting balance so the account matches the bank again.
   */
  private async removeRetired(account: LinkedAccount, bankBalance: Minor): Promise<void> {
    if ((await this.repository.transactionEdits.deleteImportedByPayee(account.id, POT_TRANSFER_PAYEE)) === 0) return;
    const { balance } = await this.repository.accounts.getAccount(account.id);
    if (bankBalance === balance) return;
    await this.repository.statements.adjustStartingBalance(account.id, bankBalance - balance, toIsoDate(this.now()));
  }

  /** The balances are kept so the app can show when its own and the bank's disagree. */
  private async markSynced(
    { account, pots }: SyncPlan,
    potAccounts: ReadonlyMap<string, PotAccount>,
    balance: Minor,
    owed: ReadonlyMap<string, Minor>,
  ): Promise<void> {
    await this.repository.bankLinks.markSynced(account.id, this.now().toISOString(), balance);
    for (const pot of pots) {
      // Its pending payments are added back, as the account's are.
      const potBalance = pot.balance - (owed.get(pot.id) ?? 0);
      await this.repository.bankLinks.markSynced(potAccounts.get(pot.id)?.accountId as string, this.now().toISOString(), potBalance);
    }
  }
}
