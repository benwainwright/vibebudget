import { getDayPartOf, requirePresent, MS_PER_DAY, sum, toIsoDate, hasText } from '@budget/core';
import type { MonzoPot, MonzoTransaction, MonzoWebhook } from '#src/monzo/types.ts';
import { buildPotAccountId, buildPotMove } from './pot-accounts.ts';
import { buildStartingPots, buildStartingTransactions } from './starting-data.ts';

export const ACCOUNT_ID = 'acc_mock_monzo';

const STARTING_BALANCE = 30_000;
const PENCE = 100;

export type NewTransaction = Partial<MonzoTransaction> & Pick<MonzoTransaction, 'amount' | 'created' | 'description'>;

export interface NewPotPayment {
  pot: MonzoPot;
  amount: number;
  name: string;
  created: string;
  pending: boolean;
  scheme: string;
}

export const toPence = (pounds: string): number => Math.round(Number(pounds) * PENCE);

export class MockMonzo {
  public readonly pots: MonzoPot[] = buildStartingPots();
  public balance = STARTING_BALANCE;
  public webhooks: MonzoWebhook[] = [];
  private counter = 0;
  private readonly today: () => Date;
  private readonly minimums = new Map<string, number>();
  private readonly dedupeIds = new Set<string>();
  private readonly potPayments = new Map<string, MonzoTransaction[]>();
  private readonly transactions: MonzoTransaction[] = [];

  public constructor(today: () => Date) {
    this.today = today;
    const startDate = toIsoDate(today());
    const daysToFirstOfMonth = 1 - Number(getDayPartOf(startDate));
    const starting = buildStartingTransactions((days) => this.addDaysToNow(Math.max(days, daysToFirstOfMonth)));
    for (const transaction of starting) {
      this.add(transaction);
    }
  }

  public get totalBalance(): number {
    return this.balance + sum(this.pots.map((pot) => pot.balance));
  }

  public readNow(): string {
    return this.today().toISOString();
  }

  public addDaysToNow(days: number): string {
    return `${toIsoDate(new Date(this.today().getTime() + days * MS_PER_DAY))}T09:00:00.000Z`;
  }

  public takeNextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}_${String(this.counter)}`;
  }

  public findPot(potId: string | undefined): MonzoPot | undefined {
    return this.pots.find((pot) => pot.id === potId);
  }

  public add(transaction: NewTransaction): MonzoTransaction {
    const settled = 'settled' in transaction ? transaction.settled : transaction.created;
    if (!hasText(transaction.decline_reason)) {
      this.balance += transaction.amount;
    }
    const added = { id: this.takeNextId('tx_mock'), currency: 'GBP', notes: '', ...transaction, settled };
    this.transactions.push(added);
    return added;
  }

  public takeFromBalance(amount: number): void {
    this.balance -= amount;
  }

  public removeWebhook(id: string): void {
    this.webhooks = this.webhooks.filter((webhook) => webhook.id !== id);
  }

  public addPotMove(pot: MonzoPot, amount: number): void {
    const created = this.addDaysToNow(0);
    this.add({ created, amount: -amount, description: pot.id, scheme: 'uk_retail_pot', metadata: buildPotMove(pot.id) });
  }

  public addPotPayment({ pot, amount, name, created, pending, scheme }: NewPotPayment): void {
    this.changePotBalance(pot.id, amount);
    const account = buildPotAccountId(pot.id);
    const payment: MonzoTransaction = {
      id: this.takeNextId('tx_mock'),
      created,
      amount,
      currency: 'GBP',
      notes: '',
      description: name.toUpperCase(),
      merchant: { name },
      scheme,
      settled: pending ? '' : created,
    };
    this.potPayments.set(account, [...(this.potPayments.get(account) ?? []), payment]);
  }

  public settleAll(): void {
    const fromPots = [...this.potPayments].flatMap(([, payments]) => payments);
    for (const transaction of [...this.transactions, ...fromPots]) {
      if (!hasText(transaction.settled) && !hasText(transaction.decline_reason)) {
        transaction.settled = this.readNow();
      }
    }
  }

  public setMinimum(potId: string, minimum: number): void {
    this.minimums.set(potId, minimum);
  }

  public isMovePossible(pot: MonzoPot, amount: number): boolean {
    return this.balance >= amount && pot.balance + amount >= (this.minimums.get(pot.id) ?? 0);
  }

  public hasMoved(dedupeId: string): boolean {
    return this.dedupeIds.has(dedupeId);
  }

  public moveOnce({ pot, amount, dedupeId }: { pot: MonzoPot; amount: number; dedupeId: string }): void {
    this.dedupeIds.add(dedupeId);
    this.changePotBalance(pot.id, amount);
    this.addPotMove(pot, amount);
  }

  public listTransactionsOf(accountId: string): readonly MonzoTransaction[] {
    return accountId.startsWith(buildPotAccountId('pot_')) ? (this.potPayments.get(accountId) ?? []) : this.transactions;
  }

  private changePotBalance(potId: string, amount: number): void {
    const pot = requirePresent(this.findPot(potId));
    pot.balance += amount;
  }
}
