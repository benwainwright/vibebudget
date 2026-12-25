import type { Database } from '../db/client.ts';
import { AccountsStore } from './accounts.ts';
import { BankLinksStore } from './bank-links.ts';
import { PotsStore } from './pots.ts';
import { CategoriesStore } from './categories.ts';
import { CategoryDeletionStore } from './category-deletion.ts';
import { TargetsStore } from './targets.ts';
import { AssignmentsStore } from './assignments.ts';
import { BudgetStore } from './budget.ts';
import { TransactionsStore } from './transactions.ts';
import { TransactionEditsStore } from './transaction-edits.ts';
import { TransfersStore } from './transfers.ts';
import { SplitsStore } from './splits.ts';
import { ReportsStore } from './reports.ts';
import { PendingStore } from './pending.ts';
import { PendingPairsStore } from './pending-pairs.ts';
import { TypedInStore } from './typed-in.ts';
import { ImportsStore } from './imports.ts';
import { StatementsStore } from './statements.ts';
import { RulesStore } from './rules.ts';
import { PayeesStore } from './payees.ts';
import { SchedulesStore } from './schedules.ts';
import { SchedulePaymentsStore } from './schedule-payments.ts';
import { SettingsStore } from './settings.ts';
import { CopiesStore } from './copies.ts';
import { AutoBudgetRunsStore } from './auto-budget-runs.ts';
import { AccessTokensStore } from './access-tokens.ts';
import { HistoryStore } from './history.ts';
import { ScenariosStore } from './scenarios.ts';

export type { HistoryRow } from './history.ts';
export type { RecurringMatch } from './schedules.ts';
export { ACCESS_TOKEN_PREFIX, accessTokenPerson } from './access-tokens.ts';
export { claimEach } from './claim-each.ts';
export { STARTING_BALANCE_ID } from './shared.ts';
export type {
  BankLink,
  ImportedTransaction,
  LinkedAccount,
  NewBankLink,
  NewLinkedAccount,
  PendingKey,
  PendingLinks,
  PotAccountRow,
  PotTransferRecord,
  TagCount,
  TransactionFilter,
  TransactionLinks,
  TransactionOrder,
  TransactionPage,
} from './shared.ts';

/** All reads and writes of budget data go through here, each part of it through a store of its own. */
export class Repository {
  readonly accounts: AccountsStore;
  readonly bankLinks: BankLinksStore;
  readonly pots: PotsStore;
  readonly categories: CategoriesStore;
  readonly categoryDeletion: CategoryDeletionStore;
  readonly targets: TargetsStore;
  readonly assignments: AssignmentsStore;
  readonly budget: BudgetStore;
  readonly transactions: TransactionsStore;
  readonly transactionEdits: TransactionEditsStore;
  readonly transfers: TransfersStore;
  readonly splits: SplitsStore;
  readonly reports: ReportsStore;
  readonly pending: PendingStore;
  readonly pendingPairs: PendingPairsStore;
  readonly typedIn: TypedInStore;
  readonly imports: ImportsStore;
  readonly statements: StatementsStore;
  readonly rules: RulesStore;
  readonly payees: PayeesStore;
  readonly schedules: SchedulesStore;
  readonly schedulePayments: SchedulePaymentsStore;
  readonly settings: SettingsStore;
  readonly copies: CopiesStore;
  readonly autoBudgetRuns: AutoBudgetRunsStore;
  readonly accessTokens: AccessTokensStore;
  readonly history: HistoryStore;
  readonly scenarios: ScenariosStore;

  constructor(private readonly db: Database) {
    this.accounts = new AccountsStore(db, this);
    this.bankLinks = new BankLinksStore(db, this);
    this.pots = new PotsStore(db);
    this.categories = new CategoriesStore(db, this);
    this.categoryDeletion = new CategoryDeletionStore(db, this);
    this.targets = new TargetsStore(db, this);
    this.assignments = new AssignmentsStore(db, this);
    this.budget = new BudgetStore(db, this);
    this.transactions = new TransactionsStore(db, this);
    this.transactionEdits = new TransactionEditsStore(db, this);
    this.transfers = new TransfersStore(db, this);
    this.splits = new SplitsStore(db, this);
    this.reports = new ReportsStore(db);
    this.pending = new PendingStore(db, this);
    this.pendingPairs = new PendingPairsStore(db, this);
    this.typedIn = new TypedInStore(db, this);
    this.imports = new ImportsStore(db, this);
    this.statements = new StatementsStore(db, this);
    this.rules = new RulesStore(db, this);
    this.payees = new PayeesStore(db, this);
    this.schedules = new SchedulesStore(db, this);
    this.schedulePayments = new SchedulePaymentsStore(db, this);
    this.settings = new SettingsStore(db);
    this.copies = new CopiesStore(db);
    this.autoBudgetRuns = new AutoBudgetRunsStore(db);
    this.accessTokens = new AccessTokensStore(db);
    this.history = new HistoryStore(db);
    this.scenarios = new ScenariosStore(db);
  }

  /**
   * Makes several changes as one: nothing else sees any of them until they're
   * all in, and if one fails, none of them stay. They must all go through the
   * repository `work` is given, which is this one inside a database transaction.
   */
  atOnce<T>(work: (repository: Repository) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => work(new Repository(tx)));
  }
}
