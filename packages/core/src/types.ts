import type { PaymentPart } from './matching.ts';
import type { TargetProgress, TargetRule } from './targets.ts';
import type { Minor } from './money.ts';
import type { IsoDate, Month } from './month.ts';

export const INCOME_CATEGORY_ID = 'income';

export const TRANSFER_CATEGORY_ID = 'transfer';

export const TRANSFER_PAYEE = 'Transfer';
export const TRANSFER_PAYEE_FIXED = `“${TRANSFER_PAYEE}” is the payee of every transfer, and can’t be changed.`;

export const BANK_KEEPS_TRANSACTIONS = 'This account is linked to the bank, so its transactions can’t be deleted.';
export const BANK_SETS_AMOUNT_AND_DATE = 'This account is linked to the bank, which sets the amount and date.';

export const SPLIT_CATEGORY_ID = 'split';

export const RESERVED_CATEGORY_IDS = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID] as const;

export interface Split {
  categoryId: string;
  amount: Minor;
  payee: string;
  transferAccountId: string | null;
}

export const ACCOUNT_TYPES = ['current', 'savings', 'credit', 'cash'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  onBudget: boolean;
  closed: boolean;
  hidden: boolean;
  currency: string;
  balance: Minor;
  bankBalance: Minor | null;
  lastSyncedAt: string | null;
  bank: LinkedBank | null;
  pot: { accountId: string; potId: string; spentOn: string | null } | null;
  withdrawalsFrom: string | null;
}

export const isCashSetAside = ({ type, onBudget }: Pick<Account, 'type' | 'onBudget'>): boolean => type === 'cash' && onBudget;

export interface LinkedBank {
  status: 'linked' | 'expired';
  lastSyncedAt: string | null;
  accessExpiresAt: string | null;
}

export interface Transaction {
  id: string;
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  originalPayee?: string;
  bankPayee?: string | null;
  memo: string;
  memoByHand: boolean;
  note: string;
  tags: string[];
  categoryId: string | null;
  categoryByHand: boolean;
  source: 'manual' | 'bank';
  recurringId: string | null;
  splits: Split[];
  transferAccountId: string | null;
  balance?: Minor;
  awaitingBank?: boolean;
  pending?: boolean;
}

export interface CategoryGroup {
  id: string;
  name: string;
  sortOrder: number;
  potId: string | null;
}

export interface Category {
  id: string;
  groupId: string;
  name: string;
  sortOrder: number;
  hidden: boolean;
  potId: string | null;
}

export interface CategoryTarget extends Partial<Omit<TargetRule, 'amount'>> {
  categoryId: string;
  month: Month;
  amount: Minor | null;
}

export interface TargetSnooze {
  categoryId: string;
  month: Month;
}

export interface GivenUp {
  categoryId: string;
  month: Month;
  amount: Minor;
}

export interface Assignment {
  month: Month;
  categoryId: string;
  amount: Minor;
}

export interface BudgetCategoryLine {
  id: string;
  name: string;
  hidden: boolean;
  target: Minor | null;
  targetFunded: Minor;
  targetLikely?: Minor | null;
  targetRule: TargetRule | null;
  targetProgress?: TargetProgress | null;
  targetSetHere: boolean;
  targetBefore?: TargetRule | null | undefined;
  targetSnoozed: boolean;
  targetGivenUp?: Minor;
  assigned: Minor;
  activity: Minor;
  cashActivity?: Minor;
  available: Minor;
  leftoverNotCounted?: Minor;
  owedBefore?: Minor;
  surplus?: Minor | null;
  scheduled: ScheduledPayment[];
  billsShort: Minor;
}

export interface ScheduledPayment {
  recurringId: string;
  name: string;
  date: IsoDate;
  amount: Minor | null;
  status: 'paid' | 'due' | 'late' | 'dismissed';
}

export interface ExpectedPayment extends ScheduledPayment {
  due: IsoDate;
  splits: PaymentPart[];
  usual: { amount: Minor | null; categoryId: string | null; isSalary: boolean };
}

export interface BudgetGroupLine {
  id: string;
  name: string;
  assigned: Minor;
  activity: Minor;
  cashActivity?: Minor;
  available: Minor;
  categories: BudgetCategoryLine[];
}

export interface BudgetMonth {
  billsUntil?: IsoDate;
  month: Month;
  readyToAssign: Minor;
  cashSetAside?: Minor;
  income: Minor;
  assigned: Minor;
  activity: Minor;
  cashActivity?: Minor;
  available: Minor;
  overspentLastMonth: Minor;
  overspentEarlier?: Minor;
  uncategorised: number;
  groups: BudgetGroupLine[];
}

export const TRANSACTION_SORTS = ['date', 'account', 'payee', 'category', 'memo', 'note', 'amount'] as const;
export type TransactionSort = (typeof TRANSACTION_SORTS)[number];

export const TRANSACTION_COLUMNS = ['date', 'account', 'payee', 'category', 'memo', 'note', 'amount', 'balance'] as const;
export type TransactionColumn = (typeof TRANSACTION_COLUMNS)[number];
export type SortOrder = 'asc' | 'desc';

export interface CategoryActivityItem {
  id: string;
  date: IsoDate;
  payee: string;
  amount: Minor;
  account: string;
  split: boolean;
}

export interface SpendingReport {
  months: string[];
  rows: SpendingRow[];
  income: SpendingRow[];
}

export type ReportKind = 'spending' | 'income';

export interface ReportActivity {
  id: string;
  transactionId: string;
  date: IsoDate;
  payee: string;
  memo: string;
  account: string;
  categoryId: string | null;
  amount: Minor;
}

export interface AccountBalances {
  accountId: string;
  name: string;
  balances: Minor[];
}

export interface BalanceReport {
  months: string[];
  accounts: AccountBalances[];
}

export interface PayeeReport {
  months: string[];
  rows: PayeeSpendingRow[];
}

export interface PayeeSpendingRow {
  payee: string;
  amounts: Minor[];
  total: Minor;
  count: number;
}

export interface SpendingRow {
  categoryId: string | null;
  amounts: Minor[];
  total: Minor;
}

export const DASHBOARD_SECTIONS = [
  'accounts',
  'waiting',
  'forecast',
  'overspent',
  'pace',
  'uncategorised',
  'upcoming',
  'schedules',
  'prices',
  'review',
  'bills',
  'summary',
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

export interface DashboardLayout {
  order: DashboardSection[];
  hidden: DashboardSection[];
  categories: string[];
}

export interface AccessToken {
  id: string;
  name: string;
  canChange: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface User {
  id: string;
  name: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface Me extends User {
  ownMonzoClient: boolean | null;
}
