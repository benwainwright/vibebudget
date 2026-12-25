import type { PaymentPart } from './matching.ts';
import type { TargetProgress, TargetRule } from './targets.ts';
import type { Minor } from './money.ts';
import type { IsoDate, Month } from './month.ts';

/** Transactions given this category id become money that is Ready to Assign. */
export const INCOME_CATEGORY_ID = 'income';
/** Transactions given this category id are moves between your own accounts. */
export const TRANSFER_CATEGORY_ID = 'transfer';
/** The payee every transfer has, which can't be changed: its other account says where the money went. */
export const TRANSFER_PAYEE = 'Transfer';
export const TRANSFER_PAYEE_FIXED = `“${TRANSFER_PAYEE}” is the payee of every transfer, and can’t be changed.`;

/** The category of a transaction split across several categories; its splits say which. */
export const SPLIT_CATEGORY_ID = 'split';

export const RESERVED_CATEGORY_IDS = [INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID] as const;

/** One part of a split transaction. */
export interface Split {
  categoryId: string;
  amount: Minor;
  /** Who this part was paid to, when it differs from the transaction's payee. */
  payee: string;
  /** For a part that is a transfer (TRANSFER_CATEGORY_ID): the other account. */
  transferAccountId: string | null;
}

export const ACCOUNT_TYPES = ['current', 'savings', 'credit', 'cash'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Off-budget (tracking) accounts are excluded from the budget maths. */
  onBudget: boolean;
  closed: boolean;
  /** Hidden accounts are left out of the sidebar, but still sync and count. */
  hidden: boolean;
  currency: string;
  balance: Minor;
  /** What the bank said the balance was at the last sync, when it says; compare with `balance`. */
  bankBalance: Minor | null;
  /** When it last synced with a bank, even if it isn't linked now (such as an imported account). */
  lastSyncedAt: string | null;
  bank: LinkedBank | null;
  /**
   * For a bank's savings pot, kept as an account of its own: the account it
   * belongs to and the bank's id for the pot. Money moved between them is a
   * transfer, unless `spentOn` names the category it counts as spent on.
   */
  pot: { accountId: string; potId: string; spentOn: string | null } | null;
}

/** How a bank account's webhook stands: where the bank sends news of payments, and what it sent last. */
export interface WebhookStatus {
  accountId: string;
  /** When the app last made sure the bank has the webhook, or null if it never has. */
  checkedAt: string | null;
  /** Where the bank sends it, with the secret part hidden. */
  address: string | null;
  /** Why the last check failed, if it did. */
  error: string | null;
  /** The last message the bank sent, and what the app did with it. */
  lastMessage: { at: string; outcome: string; amount: Minor | null } | null;
}

export interface LinkedBank {
  provider: BankProviderId;
  institutionId: string;
  institutionName: string;
  /** "expired" means the bank stopped sharing data and the account must be reconnected. */
  status: 'linked' | 'expired';
  lastSyncedAt: string | null;
  /** When the bank's consent expires and the account must be re-linked. */
  accessExpiresAt: string | null;
}

export interface Transaction {
  id: string;
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  /** Only on a transfer, whose payee is TRANSFER_PAYEE: the name it came with, which it gets back if it stops being one. */
  originalPayee?: string;
  /** Text from the bank, set by a rule, or typed in. */
  memo: string;
  /** True when you typed the memo yourself: rules leave it alone. Clearing it hands it back to them. */
  memoByHand: boolean;
  /** Your own note about it. */
  note: string;
  /** Labels for finding it again, lower case and without duplicates. */
  tags: string[];
  /** A category id, INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, or null when not yet categorised. */
  categoryId: string | null;
  /** True when you chose the category yourself: rules and schedules leave it alone. Choosing no category hands it back to them. */
  categoryByHand: boolean;
  source: 'manual' | 'bank';
  /** The recurring transaction this one was recognised as, if any. */
  recurringId: string | null;
  /** The parts of a split transaction (category SPLIT_CATEGORY_ID); empty otherwise. */
  splits: Split[];
  /** For a transfer, the other account: the money's other side is a transaction there. */
  transferAccountId: string | null;
  /** The account's balance once this transaction is counted. Only on transactions listed by the server. */
  balance?: Minor;
  /** Typed in by hand and waiting for the bank's transaction to pair with. */
  awaitingBank?: boolean;
  /** Waiting for the bank's pending payment it was paired with to settle. */
  pendingImportId?: string;
}

export interface CategoryGroup {
  id: string;
  name: string;
  sortOrder: number;
  /** The Monzo pot that holds this group's money, unless a category names its own. */
  potId: string | null;
}

export interface Category {
  id: string;
  groupId: string;
  name: string;
  sortOrder: number;
  hidden: boolean;
  /** The Monzo pot that holds this category's money. */
  potId: string | null;
}

/**
 * A category's target from a month on, until a later one replaces it.
 * A null amount ends the target from that month. What it asks for is left
 * out of targets made before targets had kinds: those are monthly, due at
 * the end of the month, and refill.
 */
export interface CategoryTarget extends Partial<Omit<TargetRule, 'amount'>> {
  categoryId: string;
  month: Month;
  amount: Minor | null;
}

/** A month a category's target is snoozed in: it asks for nothing then. */
export interface TargetSnooze {
  categoryId: string;
  month: Month;
}

export interface Assignment {
  month: Month;
  categoryId: string;
  amount: Minor;
}

/** The open-banking services the app can fetch bank data through. */
export const BANK_PROVIDERS = ['monzo', 'enablebanking', 'gocardless'] as const;
export type BankProviderId = (typeof BANK_PROVIDERS)[number];

export const BANK_PROVIDER_NAMES: Record<BankProviderId, string> = {
  monzo: 'Monzo',
  enablebanking: 'Enable Banking',
  gocardless: 'GoCardless',
};

export interface Institution {
  id: string;
  name: string;
  logo: string;
}

export interface BudgetCategoryLine {
  id: string;
  name: string;
  hidden: boolean;
  /** What the target asks for this month (the most recent one set in or before it), or null with none. */
  target: Minor | null;
  /** How much of `target` the month has: what's assigned, plus what was left over for a refill. */
  targetFunded: Minor;
  /**
   * What a longer target will likely ask of a month still to come: `target`
   * as it would be with every month before it, from this one, having met its
   * own. Null for other targets and months, where `target` says it.
   */
  targetLikely?: Minor | null;
  /** The target itself. */
  targetRule: TargetRule | null;
  /** How far through funding the target is, or null without one. Left out by the app before the server says. */
  targetProgress?: TargetProgress | null;
  /** True when the target was set in this month rather than carried on from an earlier one. */
  targetSetHere: boolean;
  /** The earlier target this month's took over from, which resetting it goes back to, or null with none to go back to. */
  targetBefore?: TargetRule | null;
  /** True when the target is snoozed this month, so asks for nothing. */
  targetSnoozed: boolean;
  assigned: Minor;
  activity: Minor;
  available: Minor;
  /** How much of `available` is left over from the month before, and doesn't count towards this month's target or bills. */
  leftoverNotCounted?: Minor;
  /** In a month still to come, what the category's unpaid payments before it still need: `available` has that money in it too. */
  owedBefore?: Minor;
  /** Scheduled payments into or out of the category that fall in this month, by date. */
  scheduled: ScheduledPayment[];
  /** How much more the category needs to cover the payments still to come before the next pay day; 0 when it has enough. */
  billsShort: Minor;
}

/** One occurrence of a scheduled transaction in a month. */
export interface ScheduledPayment {
  recurringId: string;
  name: string;
  date: IsoDate;
  /** Signed like a transaction; null when the schedule has no expected amount. */
  amount: Minor | null;
  /** paid: a matching transaction was seen; due: still to come; late: its date has passed without one; dismissed: you said it isn't coming. */
  status: 'paid' | 'due' | 'late' | 'dismissed';
}

/** A scheduled payment still to come, which you can change just this once. */
export interface ExpectedPayment extends ScheduledPayment {
  /** The date the schedule gives it; `date` is when it's now expected. */
  due: IsoDate;
  /** How you plan to split it; empty to give it all to the schedule's category. */
  splits: PaymentPart[];
  /** What the schedule says, before any change to this payment. */
  usual: { amount: Minor | null; categoryId: string | null; isSalary: boolean };
}

export interface BudgetGroupLine {
  id: string;
  name: string;
  assigned: Minor;
  activity: Minor;
  available: Minor;
  categories: BudgetCategoryLine[];
}

export interface BudgetMonth {
  /** The day before the next pay day: `billsShort` leaves out payments after it. */
  billsUntil?: IsoDate;
  month: Month;
  /** Income received up to the end of this month that has not yet been assigned. */
  readyToAssign: Minor;
  /** Income received during this month. */
  income: Minor;
  assigned: Minor;
  activity: Minor;
  available: Minor;
  /** Cash overspending from the previous month, taken out of Ready to Assign. */
  overspentLastMonth: Minor;
  /** Number of on-budget transactions in this month without a category. */
  uncategorised: number;
  groups: BudgetGroupLine[];
}

/** What a transactions list can be sorted by. */
export const TRANSACTION_SORTS = ['date', 'account', 'payee', 'category', 'amount'] as const;
export type TransactionSort = (typeof TRANSACTION_SORTS)[number];
export type SortOrder = 'asc' | 'desc';

/** One transaction, or one part of a split one, that a category's activity in a month is made of. */
export interface CategoryActivityItem {
  /** The transaction's id, or the part's. */
  id: string;
  date: IsoDate;
  payee: string;
  amount: Minor;
  /** The name of the account it's in. */
  account: string;
  /** True for a part of a split transaction. */
  split: boolean;
}

/** Money spent in each category, month by month. */
export interface SpendingReport {
  months: string[];
  rows: SpendingRow[];
  /** What came in, a row for each income category. Unlike spending, positive is money in. */
  income: SpendingRow[];
}

/** The two halves of the spending report. */
export type ReportKind = 'spending' | 'income';

/** A transaction, or a part of a split one, behind an amount in the spending report. */
export interface ReportActivity {
  /** The transaction's id, or the split part's. */
  id: string;
  transactionId: string;
  date: IsoDate;
  payee: string;
  memo: string;
  /** null for a transaction without a category yet. */
  categoryId: string | null;
  /** Counted as the report counts it: positive is money out for spending, and money in for income. */
  amount: Minor;
}

/** What went to each payee, a column a month. */
export interface PayeeReport {
  months: string[];
  rows: PayeeSpendingRow[];
}

export interface PayeeSpendingRow {
  payee: string;
  /** Spent in each of the report's months, in the same order. Positive is money out; a refund takes away. */
  amounts: Minor[];
  total: Minor;
  /** How many payments there were. */
  count: number;
}

export interface SpendingRow {
  /** null for transactions without a category yet. */
  categoryId: string | null;
  /** Spent in each of the report's months, in the same order. Positive is money out; a refund takes away. */
  amounts: Minor[];
  total: Minor;
}

/** A card payment the bank hasn't settled yet. It counts towards nothing until it does. */
export interface PendingTransaction {
  accountId: string;
  /** The bank's id, which the transaction keeps once it settles. */
  importId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  /** Only on a transfer, as on a transaction: the bank's name for it. */
  originalPayee?: string;
  memo: string;
  /** From rules or payee memory, or chosen by you; the transaction gets your choice when it settles. */
  categoryId: string | null;
  transferAccountId: string | null;
  /** True once you've chosen the category yourself. */
  chosen: boolean;
  /** The scheduled transaction it was recognised as. */
  recurringId: string | null;
  /** The transaction typed in by hand that it's paired with, which it becomes when it settles. */
  typedId?: string;
}

/**
 * The sections of the home page, in the order they start in. 'uncategorised'
 * is the Recent card, which took the place of one of transactions with no
 * category; saved layouts know it by that name.
 */
export const DASHBOARD_SECTIONS = [
  'accounts',
  'waiting',
  'forecast',
  'overspent',
  'uncategorised',
  'upcoming',
  'schedules',
  'bills',
  'summary',
] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

/** How the home page is laid out. */
export interface DashboardLayout {
  /** Every section, top to bottom. */
  order: DashboardSection[];
  hidden: DashboardSection[];
  /** The categories the budget summary shows, in order. */
  categories: string[];
}

/** A token for reaching the API from another program; the token itself is only shown once, when made. */
export interface AccessToken {
  id: string;
  name: string;
  /** False when it can only read. */
  canChange: boolean;
  createdAt: string;
  /** When it was last used, or null if it never has been. */
  lastUsedAt: string | null;
}

/** Someone who can sign in, each with a budget of their own. */
export interface User {
  id: string;
  name: string;
  /** Can add and remove people. */
  isAdmin: boolean;
  createdAt: string;
}

/** Whoever is signed in. */
export interface Me extends User {
  /**
   * Whether they've given the app a Monzo client of their own, which linking
   * Monzo needs. Null for the first person, who uses the one the app is set up with.
   */
  ownMonzoClient: boolean | null;
}
