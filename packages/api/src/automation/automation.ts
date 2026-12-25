import {
  automate,
  explainCategory,
  matchesQueryText,
  originalPayee,
  type CategoryExplanation,
  type IsoDate,
  type QueryNames,
  type RecurringSummary,
  type ScheduleSuggestion,
  type Transaction,
} from '@budget/core';
import type { ImportedTransaction, Repository } from '../repository/index.ts';
import { changesToPending, changesToSaved, countChanges, recategorisedBy, type ApplyResult, type Automations } from './link-saved.ts';
import { readQueryNames } from './names.ts';
import { payeesToLookUp, prepareImport, withPayeeCategory } from './prepare-import.ts';
import { ScheduleSuggestions, type SuggestionScope } from './schedule-suggestions.ts';
import { summaryOf } from './summaries.ts';

/** Examples of what a query matches, shown while you write it. */
const PREVIEW_EXAMPLES = 10;

/** Applies rules and recurring transactions to transactions as they arrive, or on request. */
export class Automation {
  private readonly scheduleSuggestions: ScheduleSuggestions;

  constructor(private readonly repository: Repository) {
    this.scheduleSuggestions = new ScheduleSuggestions(repository);
  }

  names(): Promise<QueryNames> {
    return readQueryNames(this.repository);
  }

  private async automations({ rulesToo = true } = {}): Promise<Automations> {
    const [rules, recurring, names] = await Promise.all([
      rulesToo ? this.repository.rules.listRules() : [],
      this.repository.schedules.listRecurring(),
      this.names(),
    ]);
    return { rules, recurring, names };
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
    const automations = await this.automations();
    const prepared = transactions.map((transaction) => prepareImport(accountId, transaction, automations));
    if (!payeeMemory) return prepared;
    const lastUsed = await this.repository.payees.payeeCategories(payeesToLookUp(prepared));
    return prepared.map((transaction) => withPayeeCategory(transaction, lastUsed));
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
    const [automations, transactions] = await Promise.all([
      this.automations({ rulesToo }),
      this.repository.transactions.listTransactions(),
    ]);
    const saved = changesToSaved(transactions, automations);
    await this.repository.rules.saveLinks(saved.map(({ after }) => after));
    const pending = rulesToo ? changesToPending(await this.repository.pending.listPending(), automations) : [];
    await this.repository.rules.savePendingLinks(pending);
    return countChanges(saved, pending);
  }

  /**
   * Gives every saved transaction a rule matches the rule's category, even
   * one a schedule or an earlier rule gave another. Splits, transfers and
   * categories you chose yourself are left as they are, as is anything with
   * no category, which `apply` fills in.
   */
  async recategorise(ruleId: string): Promise<number> {
    const rule = (await this.repository.rules.listRules()).find((candidate) => candidate.id === ruleId);
    if (!rule?.categoryId) return 0;
    const changes = recategorisedBy(rule, await this.repository.transactions.listTransactions(), await this.names());
    await this.repository.rules.saveLinks(changes);
    return changes.length;
  }

  /** Why a saved transaction has its category: what each rule and schedule, and the payee's last category, give it now. */
  async explain(transactionId: string): Promise<CategoryExplanation> {
    const transaction = await this.repository.transactions.getTransaction(transactionId);
    const [{ rules, recurring, names }, payeeCategoryId] = await Promise.all([
      this.automations(),
      this.repository.payees.previousPayeeCategory({ ...transaction, payee: originalPayee(transaction) }),
    ]);
    return explainCategory(transaction, rules, recurring, payeeCategoryId, names);
  }

  /** Links past transactions to a recurring transaction after it is created or its conditions change. */
  async relink(recurringId: string): Promise<ApplyResult> {
    await this.repository.schedules.unlinkRecurring(recurringId);
    return this.apply({ rulesToo: false });
  }

  suggestions(today: IsoDate, scope: SuggestionScope = 'all'): Promise<ScheduleSuggestion[]> {
    return this.scheduleSuggestions.list(today, scope);
  }

  dismissSuggestion(key: string): Promise<void> {
    return this.scheduleSuggestions.dismiss(key);
  }

  /**
   * Takes back matching or dismissing a scheduled payment, which is unpaid
   * again. A transaction matched to it goes back to the schedule that
   * recognises it, if any, and keeps its category.
   */
  async unsettlePayment(recurringId: string, due: IsoDate): Promise<void> {
    const transactionId = await this.repository.schedulePayments.unsettlePayment(recurringId, due);
    if (transactionId === null) return;
    const [transaction, { recurring, names }] = await Promise.all([
      this.repository.transactions.getTransaction(transactionId),
      this.automations({ rulesToo: false }),
    ]);
    const { recurringId: recognised } = automate(transaction, [], recurring, names);
    await this.repository.rules.saveLinks([{ id: transactionId, categoryId: transaction.categoryId, recurringId: recognised }]);
  }

  /** How many saved transactions a query matches, with the most recent few as examples. */
  async preview(query: string): Promise<{ count: number; examples: Transaction[] }> {
    const [transactions, names] = await Promise.all([this.repository.transactions.listTransactions(), this.names()]);
    const matches = transactions.filter((transaction) => matchesQueryText(query, transaction, names));
    return { count: matches.length, examples: matches.slice(0, PREVIEW_EXAMPLES) };
  }

  /** Each recurring transaction with what has matched it so far and when the next is due. */
  async recurringSummaries(today: IsoDate): Promise<RecurringSummary[]> {
    const [recurring, matches] = await Promise.all([
      this.repository.schedules.listRecurring(),
      this.repository.schedules.recurringMatches(),
    ]);
    return recurring.map((schedule) => summaryOf(schedule, matches, today));
  }
}
