import { requirePresent, INCOME_CATEGORY_ID, sum, toIsoDate, type IsoDate, type Minor, compareText, hasText } from '@budget/core';
import type { Automation } from '#src/automation/automation.ts';
import { POT_TRANSFER_PAYEE } from '#src/monzo/mapping.ts';
import type { AccountReading } from '#src/monzo/provider.ts';
import { STARTING_BALANCE_ID, type ImportedTransaction, type LinkedAccount, type PotAccountRow } from '#src/repository/shared.ts';
import { toPending, type PendingPayment } from '#src/repository/pending.ts';
import type { Repository } from '#src/repository/repository.ts';
import { listIncomeIn, buildIncomeResult } from './income.ts';
import type { LinkedMonzo } from './linked-monzo.ts';
import { logDifferences } from './log-differences.ts';
import { subtractDays, pickEarliest, OVERLAP_DAYS, listPendingIn, POT_HISTORY_DAYS, findQuickSyncStart } from './look-back.ts';
import type { PotAccounts } from './pot-accounts.ts';
import { buildFromPotId, POT_PAYMENT_DAYS, listPotMoves, type PotAccount } from './pot-moves.ts';
import type { PotPaymentsImport } from './pot-payments.ts';
import type { BankPot, SyncOptions, SyncResult } from './types.ts';

interface SyncPlan {
  account: LinkedAccount;
  pots: BankPot[];
  known: Map<string, PotAccountRow>;
  waiting: PendingPayment[];
  firstSync: boolean;
  quick: boolean;
  dateFrom: IsoDate | undefined;
}

interface AccountSyncParts {
  repository: Repository;
  linked: LinkedMonzo;
  automation: Automation;
  potAccounts: PotAccounts;
  potPayments: PotPaymentsImport;
  now: () => Date;
}

interface UsualFromInput {
  linkedAccount: LinkedAccount;
  quick: boolean;
  waiting: readonly PendingPayment[];
}

interface ToBookInput {
  plan: SyncPlan;
  accountReading: AccountReading;
  potAccounts: ReadonlyMap<string, PotAccount>;
}

interface MovesThroughPotsInput {
  syncPlan: SyncPlan;
  fetched: readonly ImportedTransaction[];
  pots: ReadonlyMap<string, PotAccount>;
}

interface BalancePotsInput {
  syncPlan: SyncPlan;
  potAccounts: ReadonlyMap<string, PotAccount>;
  bankBalance: Minor;
}

interface MarkSyncedInput {
  syncPlan: SyncPlan;
  potAccounts: ReadonlyMap<string, PotAccount>;
  balance: Minor;
  owed: ReadonlyMap<string, Minor>;
}

function findUsualStart({ linkedAccount: { lastSyncedAt }, quick, waiting }: UsualFromInput): IsoDate | undefined {
  if (lastSyncedAt === null) {
    return undefined;
  }
  return quick ? findQuickSyncStart(lastSyncedAt, waiting) : subtractDays(lastSyncedAt, OVERLAP_DAYS);
}

export class AccountSync {
  private readonly repository: Repository;
  private readonly linked: LinkedMonzo;
  private readonly automation: Automation;
  private readonly potAccounts: PotAccounts;
  private readonly potPayments: PotPaymentsImport;
  private readonly now: () => Date;

  public constructor({ repository, linked, automation, potAccounts, potPayments, now }: AccountSyncParts) {
    this.repository = repository;
    this.linked = linked;
    this.automation = automation;
    this.potAccounts = potAccounts;
    this.potPayments = potPayments;
    this.now = now;
  }

  public async sync(accountId: string, options: SyncOptions): Promise<SyncResult> {
    const plan = await this.plan(accountId, options);
    const { account, pots, firstSync, dateFrom } = plan;
    const monzo = this.linked.require();
    const reading = await this.linked.ask(account.bankLinkId, () =>
      monzo.read({ accountId: account.externalId, dateFrom, linkId: account.bankLinkId }),
    );
    await this.repository.bankLinks.restoreExpiredLink(account.bankLinkId);
    const potAccounts = await this.potAccounts.save({ linkedAccount: account, pots, fetched: reading.transactions });
    const booked = await this.toBook({ plan, accountReading: reading, potAccounts });
    const added = new Set(await this.importAll(plan, booked));
    const income = firstSync ? [] : await listIncomeIn({ repository: this.repository, booked, added });
    options.onIncome?.(income);
    const balance = reading.balance + (await this.sumPendingInLedger(accountId, reading.pending));
    if (hasText(dateFrom)) {
      await logDifferences({ repository: this.repository, accountId, since: dateFrom, bankReading: { booked, balance } });
    }
    await this.potPayments.rememberBankAccounts(reading.transactions);
    const paid = await this.potPayments.import({ ...plan, pots: plan.known, areBillsKnown: true });
    await this.settlePotBalances({ syncPlan: plan, potAccounts, bankBalance: balance });
    await this.markSynced({ syncPlan: plan, potAccounts, balance, owed: paid.owed });
    return { accountId, imported: added.size + paid.imported, ...buildIncomeResult(income) };
  }

  private async plan(accountId: string, { full = false }: SyncOptions): Promise<SyncPlan> {
    const account = await this.linked.getAccount(accountId);
    const monzo = this.linked.require();
    const pots = await this.linked.ask(account.bankLinkId, () => monzo.listAllPots(account.externalId, account.bankLinkId));
    const known = await this.repository.pots.findPotAccounts(accountId);
    const waiting = await this.repository.pending.listPending();
    const isNewPot = pots.some((pot) => !pot.deleted && !known.has(pot.id));
    const isFirstSync = account.lastSyncedAt === null;
    const isQuick = !full && !isFirstSync && !isNewPot;
    const usualFrom = findUsualStart({ linkedAccount: account, quick: isQuick, waiting: listPendingIn(waiting, accountId) });
    const dateFrom =
      isNewPot && hasText(usualFrom) ? pickEarliest(usualFrom, subtractDays(this.now().toISOString(), POT_HISTORY_DAYS)) : usualFrom;
    return { account, pots, known, waiting, firstSync: isFirstSync, quick: isQuick, dateFrom };
  }

  private async toBook({
    plan,
    accountReading: { transactions, pending, balance },
    potAccounts,
  }: ToBookInput): Promise<ImportedTransaction[]> {
    const accountId = plan.account.id;
    const moves = await this.findMovesThroughPots({ syncPlan: plan, fetched: transactions, pots: potAccounts });
    const others = await this.automation.prepareForImport(
      accountId,
      transactions.filter((transaction) => transaction.potTransfer !== true),
    );
    const booked = [...others, ...moves];
    const opening = plan.firstSync ? this.buildStartingBalance(booked, balance) : [];
    const waiting = await this.automation.prepareForImport(accountId, pending);
    return [...booked, ...opening, ...waiting.map((payment) => toPending(payment))];
  }

  private async importAll({ account, waiting, dateFrom = '' }: SyncPlan, booked: readonly ImportedTransaction[]): Promise<string[]> {
    await this.repository.pending.dropUnlisted({ since: dateFrom, known: listPendingIn(waiting, account.id), listed: booked });
    return this.repository.imports.importNew(account.id, booked);
  }

  private async findMovesThroughPots({
    syncPlan: { account, quick, dateFrom },
    fetched,
    pots,
  }: MovesThroughPotsInput): Promise<ImportedTransaction[]> {
    const bills = fetched.filter((transaction) => hasText(transaction.potId) && transaction.potTransfer !== true);
    const covered = await this.repository.imports.findKnownImports(
      account.id,
      bills.map((bill) => buildFromPotId(bill.importId)),
    );
    const billsFrom = quick ? subtractDays(requirePresent(dateFrom), -POT_PAYMENT_DAYS) : '';
    return listPotMoves({ fetched, pots, covered, billsFrom });
  }

  private buildStartingBalance(booked: readonly ImportedTransaction[], balance: Minor): ImportedTransaction[] {
    const amount = balance - sum(booked.map((transaction) => transaction.amount));
    if (amount === 0) {
      return [];
    }
    const date = booked.map((transaction) => transaction.date).toSorted(compareText)[0] ?? toIsoDate(this.now());
    const about = { payee: 'Starting balance', memo: '', categoryId: INCOME_CATEGORY_ID, recurringId: null };
    return [{ importId: STARTING_BALANCE_ID, date, amount, ...about }];
  }

  private async sumPendingInLedger(accountId: string, pending: readonly ImportedTransaction[]): Promise<Minor> {
    const inLedger = await this.repository.imports.findKnownImports(
      accountId,
      pending.map((payment) => payment.importId),
    );
    return sum(pending.filter((payment) => inLedger.has(payment.importId)).map((payment) => payment.amount));
  }

  private async settlePotBalances({ syncPlan: { account, pots, firstSync }, potAccounts, bankBalance }: BalancePotsInput) {
    const openings = await this.potAccounts.open({ accountId: account.id, pots, potAccounts });
    if (!firstSync) {
      await this.removeRetired(account, bankBalance);
    } else if (openings !== 0) {
      await this.repository.statements.adjustStartingBalance({ accountId: account.id, by: openings, today: toIsoDate(this.now()) });
    }
  }

  private async removeRetired(account: LinkedAccount, bankBalance: Minor): Promise<void> {
    if ((await this.repository.transactionEdits.deletePotMovesFromEarlierVersions(account.id, POT_TRANSFER_PAYEE)) === 0) {
      return;
    }
    const { balance } = await this.repository.accounts.getAccount(account.id);
    if (bankBalance === balance) {
      return;
    }
    await this.repository.statements.adjustStartingBalance({
      accountId: account.id,
      by: bankBalance - balance,
      today: toIsoDate(this.now()),
    });
  }

  private async markSynced({ syncPlan: { account, pots }, potAccounts, balance, owed }: MarkSyncedInput): Promise<void> {
    await this.repository.bankLinks.markSynced({ accountId: account.id, at: this.now().toISOString(), bankBalance: balance });
    for (const pot of pots) {
      const accountId = potAccounts.get(pot.id)?.accountId;
      if (accountId === undefined) {
        continue;
      }
      const bankBalance = pot.balance - (owed.get(pot.id) ?? 0);
      await this.repository.bankLinks.markSynced({ accountId, at: this.now().toISOString(), bankBalance });
    }
  }
}
