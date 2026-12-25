import {
  addDays,
  automate,
  expectedPayment,
  explainCategory,
  type CategoryExplanation,
  findSchedules,
  matchesQueryText,
  INCOME_CATEGORY_ID,
  nextDue,
  nextPayment,
  originalPayee,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
  type IsoDate,
  type QueryNames,
  type RecurringSummary,
  type ScheduleSuggestion,
  type Transaction,
} from '@budget/core';
import type { ImportedTransaction, Repository, TransactionLinks } from './repository/index.ts';

export interface ApplyResult {
  /** Transactions that were given a category. */
  categorised: number;
  /** Transactions that were linked to a recurring transaction. */
  linked: number;
  /** Transactions whose payee a rule renamed. */
  renamed: number;
  /** Transactions a rule gave a new memo. */
  memos: number;
}

const DISMISSED_KEY = 'dismissedScheduleSuggestions';

const SUGGESTIONS_CACHE_KEY = 'scheduleSuggestionsCache';

/**
 * Which transactions a scan for repeating payments looks through: the last
 * `RECENT_SUGGESTION_DAYS` (for the home page, which shows patterns that
 * started lately), or all of them (on the Scheduled page, when asked).
 */
export type SuggestionScope = 'recent' | 'all';
export const RECENT_SUGGESTION_DAYS = 183;

/**
 * A scan's result, kept for the rest of the day it was made, each suggestion
 * with its newest payment, so a schedule set up since can be seen to cover it.
 */
interface CachedSuggestions {
  date: IsoDate;
  found: { suggestion: ScheduleSuggestion; latest: Transaction }[];
}

/**
 * Whether rules and schedules may change a transaction's category: one with
 * none, or one they gave it. A category you chose yourself stays, as do
 * splits and transfers, which need more than a category to undo.
 */
const theirsToChange = (transaction: Transaction): boolean =>
  // One with another side and a category of its own is money spent by going into a pot.
  transaction.transferAccountId === null &&
  (transaction.categoryId === null ||
    (!transaction.categoryByHand && transaction.categoryId !== SPLIT_CATEGORY_ID && transaction.categoryId !== TRANSFER_CATEGORY_ID));

/** Applies rules and recurring transactions to transactions as they arrive, or on request. */
export class Automation {
  constructor(private readonly repository: Repository) {}

  /** What queries call accounts, categories and schedules, and the tags payees have. */
  async names(): Promise<QueryNames> {
    const [accounts, categories, schedules, payeeTags] = await Promise.all([
      this.repository.listAccounts(),
      this.repository.listCategories(),
      this.repository.listRecurring(),
      this.repository.payeeTagMap(),
    ]);
    return {
      payeeTags,
      accounts: new Map(accounts.map((account) => [account.id, account.name])),
      schedules: new Map(schedules.map((schedule) => [schedule.id, schedule.name])),
      categories: new Map([
        [INCOME_CATEGORY_ID, 'Ready to Assign'],
        [TRANSFER_CATEGORY_ID, 'Transfer'],
        [SPLIT_CATEGORY_ID, 'Split'],
        ...categories.map((category) => [category.id, category.name] as const),
      ]),
    };
  }

  /**
   * Categorises and links bank transactions about to be imported. Rules and
   * recurring transactions come first; then, with `payeeMemory` on, the
   * category last used for the payee fills any gap.
   */
  async forImport<T extends ImportedTransaction>(
    accountId: string,
    transactions: readonly T[],
    { payeeMemory = true }: { payeeMemory?: boolean } = {},
  ): Promise<T[]> {
    const [rules, recurring, names] = await Promise.all([this.repository.listRules(), this.repository.listRecurring(), this.names()]);
    const prepared = transactions.map((original) => {
      const result = automate({ ...original, accountId }, rules, recurring, names);
      // A rule's new name is used for everything after, the payee's last category included.
      const transaction = { ...original, payee: result.payee ?? original.payee, memo: result.memo ?? original.memo };
      const fromRules = (transaction.categoryId ?? null) === null && result.categoryId !== null;
      return {
        ...transaction,
        categoryId: transaction.categoryId ?? result.categoryId ?? null,
        recurringId: result.recurringId,
        transferAccountId: fromRules ? result.transferAccountId : null,
      };
    });
    if (!payeeMemory) return prepared;
    // Only the payees still without a category are looked up.
    const memory = await this.repository.payeeCategories(
      prepared.filter((transaction) => transaction.categoryId === null).map((transaction) => transaction.payee),
    );
    return prepared.map((transaction) =>
      transaction.categoryId === null ? { ...transaction, categoryId: memory.get(transaction.payee.toLowerCase()) ?? null } : transaction,
    );
  }

  /**
   * Runs the rules over transactions already saved. Renames payees, sets
   * memos other than ones you typed yourself, and
   * gives each transaction the category its schedule or rules give, replacing
   * any it has unless you chose it yourself (see `theirsToChange`). A recurring
   * link it already has stays. With `rulesToo` off, only recurring
   * transactions are matched. Pending payments you haven't chosen a category
   * for get the rules' category too.
   */
  async apply({ rulesToo = true } = {}): Promise<ApplyResult> {
    const [rules, recurring, transactions, names] = await Promise.all([
      rulesToo ? this.repository.listRules() : [],
      this.repository.listRecurring(),
      this.repository.listTransactions(),
      this.names(),
    ]);
    const changes: TransactionLinks[] = [];
    let categorised = 0;
    let linked = 0;
    let renamed = 0;
    let memos = 0;
    for (const transaction of transactions) {
      const result = automate(transaction, rules, recurring, names);
      const categoryId = theirsToChange(transaction) ? (result.categoryId ?? transaction.categoryId) : transaction.categoryId;
      const recurringId = transaction.recurringId ?? result.recurringId;
      // Transfers all have the one payee.
      const isTransfer = transaction.categoryId === TRANSFER_CATEGORY_ID;
      const payee = !isTransfer && result.payee !== null && result.payee !== transaction.payee ? result.payee : undefined;
      const memo = result.memo !== null && !transaction.memoByHand && result.memo !== transaction.memo ? result.memo : undefined;
      if (categoryId === transaction.categoryId && recurringId === transaction.recurringId && payee === undefined && memo === undefined)
        continue;
      if (categoryId !== transaction.categoryId) categorised++;
      if (recurringId !== transaction.recurringId) linked++;
      if (payee !== undefined) renamed++;
      if (memo !== undefined) memos++;
      const transferAccountId = categoryId !== transaction.categoryId ? result.transferAccountId : null;
      changes.push({ id: transaction.id, categoryId, recurringId, transferAccountId, payee, memo });
    }
    await this.repository.saveLinks(changes);

    // Pending payments too, so a new rule shows on them before they settle.
    if (rulesToo) {
      const pendingChanges = [];
      for (const payment of await this.repository.listPending()) {
        if (payment.chosen) continue;
        const result = automate(payment, rules, recurring, names);
        if (result.categoryId === null || result.categoryId === payment.categoryId) continue;
        categorised++;
        pendingChanges.push({
          accountId: payment.accountId,
          importId: payment.importId,
          categoryId: result.categoryId,
          recurringId: payment.recurringId ?? result.recurringId,
          transferAccountId: result.transferAccountId,
        });
      }
      await this.repository.savePendingLinks(pendingChanges);
    }
    return { categorised, linked, renamed, memos };
  }

  /**
   * Gives every saved transaction a rule matches the rule's category, even
   * one a schedule or an earlier rule gave another. Splits, transfers and
   * categories you chose yourself are left as they are, as is anything with
   * no category, which `apply` fills in.
   */
  async recategorise(ruleId: string): Promise<number> {
    const rule = (await this.repository.listRules()).find((candidate) => candidate.id === ruleId);
    if (!rule?.categoryId) return 0;
    const names = await this.names();
    const changes = (await this.repository.listTransactions())
      .filter(
        (transaction) =>
          transaction.categoryId !== null &&
          !transaction.categoryByHand &&
          transaction.categoryId !== rule.categoryId &&
          transaction.categoryId !== SPLIT_CATEGORY_ID &&
          transaction.transferAccountId === null &&
          // It can't be a transfer to the account it's in.
          transaction.accountId !== rule.transferAccountId &&
          matchesQueryText(rule.query, transaction, names),
      )
      .map((transaction) => ({
        id: transaction.id,
        categoryId: rule.categoryId,
        recurringId: transaction.recurringId,
        transferAccountId: rule.transferAccountId,
      }));
    await this.repository.saveLinks(changes);
    return changes.length;
  }

  /** Why a saved transaction has its category: what each rule and schedule, and the payee's last category, give it now. */
  async explain(transactionId: string): Promise<CategoryExplanation> {
    const transaction = await this.repository.getTransaction(transactionId);
    const [rules, recurring, names, payeeCategoryId] = await Promise.all([
      this.repository.listRules(),
      this.repository.listRecurring(),
      this.names(),
      this.repository.previousPayeeCategory({ ...transaction, payee: originalPayee(transaction) }),
    ]);
    return explainCategory(transaction, rules, recurring, payeeCategoryId, names);
  }

  /** Links past transactions to a recurring transaction after it is created or its conditions change. */
  async relink(recurringId: string): Promise<ApplyResult> {
    await this.repository.unlinkRecurring(recurringId);
    return this.apply({ rulesToo: false });
  }

  /**
   * Payments that look like a schedule nobody has set up, leaving out the ones
   * you dismissed. A scan reads a lot of transactions, so its result is kept
   * until the day changes. Whether a schedule covers one is checked afresh
   * each time from its newest payment, which needs only the schedules.
   */
  async suggestions(today: IsoDate, scope: SuggestionScope = 'all'): Promise<ScheduleSuggestion[]> {
    const key = `${SUGGESTIONS_CACHE_KEY}:${scope}`;
    const [cached, dismissed, recurring, names] = await Promise.all([
      this.repository.getSetting<CachedSuggestions>(key),
      this.repository.getSetting<string[]>(DISMISSED_KEY),
      this.repository.listRecurring(),
      this.names(),
    ]);
    let found = cached?.date === today ? cached.found : null;
    if (!found) {
      const from = scope === 'recent' ? addDays(today, -RECENT_SUGGESTION_DAYS) : '0000-01-01';
      const transactions = await this.repository.scheduleCandidates(from, today);
      const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
      found = findSchedules(transactions, recurring, today, [], names).map((suggestion) => ({
        suggestion,
        latest: byId.get((suggestion.examples[0] as { id: string }).id) as Transaction,
      }));
      await this.repository.setSetting(key, { date: today, found } satisfies CachedSuggestions);
    }
    const ignored = new Set(dismissed ?? []);
    return found
      .filter(({ suggestion }) => !ignored.has(suggestion.key))
      .filter(({ latest }) => !recurring.some((schedule) => matchesQueryText(schedule.query, latest, names)))
      .map(({ suggestion }) => suggestion);
  }

  /**
   * Takes back matching or dismissing a scheduled payment, which is unpaid
   * again. A transaction matched to it goes back to the schedule that
   * recognises it, if any, and keeps its category.
   */
  async unsettlePayment(recurringId: string, due: IsoDate): Promise<void> {
    const transactionId = await this.repository.unsettlePayment(recurringId, due);
    if (transactionId === null) return;
    const [transaction, recurring, names] = await Promise.all([
      this.repository.getTransaction(transactionId),
      this.repository.listRecurring(),
      this.names(),
    ]);
    const { recurringId: recognised } = automate(transaction, [], recurring, names);
    await this.repository.saveLinks([{ id: transactionId, categoryId: transaction.categoryId, recurringId: recognised }]);
  }

  async dismissSuggestion(key: string): Promise<void> {
    const dismissed = (await this.repository.getSetting<string[]>(DISMISSED_KEY)) ?? [];
    if (!dismissed.includes(key)) await this.repository.setSetting(DISMISSED_KEY, [...dismissed, key]);
  }

  /** How many saved transactions a query matches, with the most recent few as examples. */
  async preview(query: string): Promise<{ count: number; examples: Transaction[] }> {
    const [transactions, names] = await Promise.all([this.repository.listTransactions(), this.names()]);
    const matches = transactions.filter((transaction) => matchesQueryText(query, transaction, names));
    return { count: matches.length, examples: matches.slice(0, 10) };
  }

  /** Each recurring transaction with what has matched it so far and when the next is due. */
  async recurringSummaries(today: IsoDate): Promise<RecurringSummary[]> {
    const [recurring, matches] = await Promise.all([this.repository.listRecurring(), this.repository.recurringMatches()]);
    return recurring.map((series) => {
      const own = matches.filter((match) => match.recurringId === series.id);
      const seen = own.flatMap((match) => (match.transaction ? [match.transaction] : []));
      const latest = (settled: typeof own) => [...settled].sort((a, b) => b.date.localeCompare(a.date))[0];
      const byHand = latest(own.filter((match) => match.byHand));
      const lastSettled = latest(own)?.date ?? null;
      const next = nextPayment(series, lastSettled);
      return {
        ...series,
        matched: seen.length,
        lastDate: seen[0]?.date ?? null,
        lastAmount: seen[0]?.amount ?? null,
        nextDue: nextDue(series, lastSettled),
        next: next && expectedPayment(series, next, today),
        settledByHand: byHand ? { date: byHand.date, dismissed: byHand.dismissed } : null,
      };
    });
  }
}
