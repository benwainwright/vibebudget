import {
  automate,
  explainCategory,
  isQueryTextMatch,
  originalPayee,
  type CategoryExplanation,
  type IsoDate,
  type QueryNames,
  type RecurringSummary,
  type ScheduleSuggestion,
  type Transaction,
  hasText,
} from '@budget/core';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import type { Repository } from '#src/repository/repository.ts';
import {
  changesToPending,
  changesToSaved,
  countChanges,
  recategorisedBy,
  type ApplyResult,
  type Automations,
} from './link-saved.ts';
import { readQueryNames } from './names.ts';
import { payeesToLookUp, prepareImport, withPayeeCategory } from './prepare-import.ts';
import { ScheduleSuggestions, type SuggestionScope } from './schedule-suggestions.ts';
import { summaryOf } from './summaries.ts';

const PREVIEW_EXAMPLES = 10;

export class Automation {
  private readonly scheduleSuggestions: ScheduleSuggestions;

  public constructor(private readonly repository: Repository) {
    this.scheduleSuggestions = new ScheduleSuggestions(repository);
  }

  public names(): Promise<QueryNames> {
    return readQueryNames(this.repository);
  }

  public async forImport<T extends ImportedTransaction>(
    accountId: string,
    transactions: readonly T[],
  ): Promise<T[]> {
    const prepared = await this.forImportUnlessKnown(accountId, transactions);
    const lastUsed = await this.repository.payees.payeeCategories(payeesToLookUp(prepared));
    return prepared.map((transaction) => withPayeeCategory(transaction, lastUsed));
  }

  public async forImportUnlessKnown<T extends ImportedTransaction>(
    accountId: string,
    transactions: readonly T[],
  ): Promise<T[]> {
    const automations = await this.automations();
    return transactions.map((transaction) =>
      prepareImport({ accountId, original: transaction, automations }),
    );
  }

  public async apply({ rulesToo = true } = {}): Promise<ApplyResult> {
    const [automations, transactions] = await Promise.all([
      this.automations({ rulesToo }),
      this.repository.transactions.listTransactions(),
    ]);
    const saved = changesToSaved(transactions, automations);
    await this.repository.rules.saveLinks(saved.map(({ after }) => after));
    const pending = rulesToo
      ? changesToPending(await this.repository.pending.listPending(), automations)
      : [];
    await this.repository.rules.savePendingLinks(pending);
    return countChanges(saved, pending);
  }

  public async recategorise(ruleId: string): Promise<number> {
    const rules = await this.repository.rules.listRules();
    const rule = rules.find((candidate) => candidate.id === ruleId);
    if (!hasText(rule?.categoryId)) {
      return 0;
    }
    const changes = recategorisedBy({
      rule,
      transactions: await this.repository.transactions.listTransactions(),
      names: await this.names(),
    });
    await this.repository.rules.saveLinks(changes);
    return changes.length;
  }

  public async explain(transactionId: string): Promise<CategoryExplanation> {
    const transaction = await this.repository.transactions.getTransaction(transactionId);
    const [{ rules, recurring, names }, payeeCategoryId] = await Promise.all([
      this.automations(),
      this.repository.payees.previousPayeeCategory({
        ...transaction,
        payee: originalPayee(transaction),
      }),
    ]);
    return explainCategory({ transaction, rules, recurring, payeeCategoryId, names });
  }

  public async relink(recurringId: string): Promise<ApplyResult> {
    await this.repository.schedules.unlinkRecurring(recurringId);
    return this.apply({ rulesToo: false });
  }

  public suggestions(
    today: IsoDate,
    scope: SuggestionScope = 'all',
  ): Promise<ScheduleSuggestion[]> {
    return this.scheduleSuggestions.list(today, scope);
  }

  public dismissSuggestion(key: string): Promise<void> {
    return this.scheduleSuggestions.dismiss(key);
  }

  public async unsettlePayment(recurringId: string, due: IsoDate): Promise<void> {
    const transactionId = await this.repository.schedulePayments.unsettlePayment(recurringId, due);
    if (transactionId === null) {
      return;
    }
    const [transaction, { recurring, names }] = await Promise.all([
      this.repository.transactions.getTransaction(transactionId),
      this.automations({ rulesToo: false }),
    ]);
    const { recurringId: recognised } = automate({ transaction, rules: [], recurring, names });
    await this.repository.rules.saveLinks([
      { id: transactionId, categoryId: transaction.categoryId, recurringId: recognised },
    ]);
  }

  public async preview(query: string): Promise<{ count: number; examples: Transaction[] }> {
    const [transactions, names] = await Promise.all([
      this.repository.transactions.listTransactions(),
      this.names(),
    ]);
    const matches = transactions.filter((transaction) =>
      isQueryTextMatch({ text: query, item: transaction, names }),
    );
    return { count: matches.length, examples: matches.slice(0, PREVIEW_EXAMPLES) };
  }

  public async recurringSummaries(today: IsoDate): Promise<RecurringSummary[]> {
    const [recurring, matches] = await Promise.all([
      this.repository.schedules.listRecurring(),
      this.repository.schedules.recurringMatches(),
    ]);
    return recurring.map((schedule) => summaryOf({ schedule, matches, today }));
  }

  private async automations({ rulesToo = true } = {}): Promise<Automations> {
    const [rules, recurring, names] = await Promise.all([
      rulesToo ? this.repository.rules.listRules() : [],
      this.repository.schedules.listRecurring(),
      this.names(),
    ]);
    return { rules, recurring, names };
  }
}
