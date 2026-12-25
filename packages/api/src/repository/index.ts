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

  constructor(private readonly database: Database) {
    this.accounts = new AccountsStore(database, this);
    this.bankLinks = new BankLinksStore(database, this);
    this.pots = new PotsStore(database);
    this.categories = new CategoriesStore(database, this);
    this.categoryDeletion = new CategoryDeletionStore(database, this);
    this.targets = new TargetsStore(database, this);
    this.assignments = new AssignmentsStore(database, this);
    this.budget = new BudgetStore(database, this);
    this.transactions = new TransactionsStore(database, this);
    this.transactionEdits = new TransactionEditsStore(database, this);
    this.transfers = new TransfersStore(database, this);
    this.splits = new SplitsStore(database, this);
    this.reports = new ReportsStore(database);
    this.pending = new PendingStore(database, this);
    this.pendingPairs = new PendingPairsStore(database, this);
    this.typedIn = new TypedInStore(database, this);
    this.imports = new ImportsStore(database, this);
    this.statements = new StatementsStore(database, this);
    this.rules = new RulesStore(database, this);
    this.payees = new PayeesStore(database, this);
    this.schedules = new SchedulesStore(database, this);
    this.schedulePayments = new SchedulePaymentsStore(database, this);
    this.settings = new SettingsStore(database);
    this.copies = new CopiesStore(database);
    this.autoBudgetRuns = new AutoBudgetRunsStore(database);
    this.accessTokens = new AccessTokensStore(database);
    this.history = new HistoryStore(database);
    this.scenarios = new ScenariosStore(database);
  }

  atOnce<T>(work: (repository: Repository) => Promise<T>): Promise<T> {
    return this.database.transaction((tx) => work(new Repository(tx)));
  }
}
