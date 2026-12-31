import {
  automate,
  createAutomator,
  explainCategory,
  isQueryTextMatch,
  getOriginalPayee,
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
import { findChangesToSaved, countChanges, findRecategorisedBy, type ApplyResult, type Automations } from './link-saved.ts';
import { readQueryNames } from './names.ts';
import { readPriceRises } from './price-rises.ts';
import { listPayeesToLookUp, prepareImport, withPayeeCategory } from './prepare-import.ts';
import { ScheduleSuggestions, type SuggestionScope } from './schedule-suggestions.ts';
import { buildSummary } from './summaries.ts';

const PREVIEW_EXAMPLES = 10;

export class Automation {
  private readonly scheduleSuggestions: ScheduleSuggestions;

  public constructor(private readonly repository: Repository) {
    this.scheduleSuggestions = new ScheduleSuggestions(repository);
  }

  public readNames(): Promise<QueryNames> {
    return readQueryNames(this.repository);
  }

  public async prepareForImport<Value extends ImportedTransaction>(accountId: string, transactions: readonly Value[]): Promise<Value[]> {
    const prepared = await this.prepareForImportUnlessKnown(accountId, transactions);
    const lastUsed = await this.repository.payees.findPayeeCategories(listPayeesToLookUp(prepared));
    return prepared.map((transaction) => withPayeeCategory(transaction, lastUsed));
  }

  public async prepareForImportUnlessKnown<Value extends ImportedTransaction>(
    accountId: string,
    transactions: readonly Value[],
  ): Promise<Value[]> {
    const automations = await this.readAutomations();
    return transactions.map((transaction) => prepareImport({ accountId, original: transaction, automations }));
  }

  public async apply({ rulesToo = true } = {}): Promise<ApplyResult> {
    const { transactions, rules } = this.repository;
    const [automations, transfers] = await Promise.all([this.readAutomations({ rulesToo }), transactions.listTransferPayeesAndMemos()]);
    const rulesAndSchedules = createAutomator(automations);
    const changeable = transfers.filter((transfer) => rulesAndSchedules.canChangeTransfer(transfer));
    const transfersNamed = [...new Set(changeable.map((transfer) => getOriginalPayee(transfer)))];
    const saved = findChangesToSaved(await transactions.listForRules({ transfersNamed }), rulesAndSchedules);
    await rules.saveLinks(saved.map(({ after }) => after));
    return countChanges(saved);
  }

  public async recategorise(ruleId: string): Promise<number> {
    const rules = await this.repository.rules.listRules();
    const rule = rules.find((candidate) => candidate.id === ruleId);
    if (!hasText(rule?.categoryId)) {
      return 0;
    }
    const changes = findRecategorisedBy({
      rule,
      transactions: await this.repository.transactions.listForRules(),
      names: await this.readNames(),
    });
    await this.repository.rules.saveLinks(changes);
    return changes.length;
  }

  public async explain(transactionId: string): Promise<CategoryExplanation> {
    const transaction = await this.repository.transactions.getTransaction(transactionId);
    const [{ rules, recurring, names }, payeeCategoryId] = await Promise.all([
      this.readAutomations(),
      this.repository.payees.findPreviousPayeeCategory({ ...transaction, payee: getOriginalPayee(transaction) }),
    ]);
    return explainCategory({ transaction, rules, recurring, payeeCategoryId, names });
  }

  public async relink(recurringId: string): Promise<ApplyResult> {
    await this.repository.schedules.unlinkRecurring(recurringId);
    return this.apply({ rulesToo: false });
  }

  public listSuggestions(today: IsoDate, scope: SuggestionScope = 'all'): Promise<ScheduleSuggestion[]> {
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
      this.readAutomations({ rulesToo: false }),
    ]);
    const { recurringId: recognised } = automate({ transaction, rules: [], recurring, names });
    await this.repository.rules.saveLinks([{ id: transactionId, categoryId: transaction.categoryId, recurringId: recognised }]);
  }

  public async preview(query: string): Promise<{ count: number; examples: Transaction[] }> {
    const [transactions, names] = await Promise.all([this.repository.transactions.listTransactions(), this.readNames()]);
    const matches = transactions.filter((transaction) => isQueryTextMatch({ text: query, item: transaction, names }));
    return { count: matches.length, examples: matches.slice(0, PREVIEW_EXAMPLES) };
  }

  public async summariseRecurring(today: IsoDate): Promise<RecurringSummary[]> {
    const [recurring, matches] = await Promise.all([
      this.repository.schedules.listRecurring(),
      this.repository.schedules.listRecurringMatches(),
    ]);
    const rises = await readPriceRises({ repository: this.repository, recurring, matches, today });
    return recurring.map((schedule) => buildSummary({ schedule, matches, priceRise: rises.get(schedule.id) ?? null, today }));
  }

  private async readAutomations({ rulesToo = true } = {}): Promise<Automations> {
    const [rules, recurring, names] = await Promise.all([
      rulesToo ? this.repository.rules.listRules() : [],
      this.repository.schedules.listRecurring(),
      this.readNames(),
    ]);
    return { rules, recurring, names };
  }
}
