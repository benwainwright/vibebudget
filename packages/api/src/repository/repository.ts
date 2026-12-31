import { OnDatabase } from './on-database.ts';
import { WithdrawalsStore } from './withdrawals.ts';
import { AccountsStore } from './accounts.ts';
import { BankLinksStore } from './bank-links.ts';
import { PotsStore } from './pots.ts';
import { CategoriesStore } from './categories.ts';
import { CategoryDeletionStore } from './category-deletion.ts';
import { TargetsStore } from './targets.ts';
import { AssignmentsStore } from './assignments.ts';
import { BudgetStore } from './budget.ts';
import { BudgetMovesStore } from './budget-moves.ts';
import { TransactionsStore } from './transactions.ts';
import { TransactionEditsStore } from './transaction-edits.ts';
import { TransfersStore } from './transfers.ts';
import { SplitsStore } from './splits.ts';
import { ReportsStore } from './reports.ts';
import { PendingStore } from './pending.ts';
import { BankUpdatesStore } from './bank-updates.ts';
import { TypedInStore } from './typed-in.ts';
import { ImportsStore } from './imports.ts';
import { StatementsStore } from './statements.ts';
import { ReviewsStore } from './reviews.ts';
import { RulesStore } from './rules.ts';
import { PayeesStore } from './payees.ts';
import { SchedulesStore } from './schedules.ts';
import { SchedulePaymentsStore } from './schedule-payments.ts';
import { SettingsStore } from './settings.ts';
import { CopiesStore } from './copies.ts';
import { AutoBudgetRunsStore } from './auto-budget-runs.ts';
import { AccessTokensStore } from './access-tokens.ts';
import { HistoryStore } from './history.ts';
import { ReceivedChangesStore } from './received-changes.ts';
import { ScenariosStore } from './scenarios.ts';
import type { Database } from '#src/db/client.ts';
import { dataVersion } from '#src/db/schema.ts';

async function waitForOtherWrites(database: Database): Promise<void> {
  await database.select({ id: dataVersion.id }).from(dataVersion).for('update');
}

export class Repository extends OnDatabase {
  public readonly accounts = new AccountsStore(this.database, this);
  public readonly withdrawals = new WithdrawalsStore(this.database, this);
  public readonly bankLinks = new BankLinksStore(this.database, this);
  public readonly pots = new PotsStore(this.database, this);
  public readonly categories = new CategoriesStore(this.database, this);
  public readonly categoryDeletion = new CategoryDeletionStore(this.database, this);
  public readonly targets = new TargetsStore(this.database, this);
  public readonly assignments = new AssignmentsStore(this.database, this);
  public readonly budget = new BudgetStore(this.database, this);
  public readonly budgetMoves = new BudgetMovesStore(this);
  public readonly transactions = new TransactionsStore(this.database, this);
  public readonly transactionEdits = new TransactionEditsStore(this.database, this);
  public readonly transfers = new TransfersStore(this.database, this);
  public readonly splits = new SplitsStore(this.database, this);
  public readonly reports = new ReportsStore(this.database);
  public readonly pending = new PendingStore(this.database, this);
  public readonly bankUpdates = new BankUpdatesStore(this.database, this);
  public readonly typedIn = new TypedInStore(this.database, this);
  public readonly imports = new ImportsStore(this.database, this);
  public readonly statements = new StatementsStore(this.database, this);
  public readonly reviews = new ReviewsStore(this);
  public readonly rules = new RulesStore(this.database, this);
  public readonly payees = new PayeesStore(this.database, this);
  public readonly schedules = new SchedulesStore(this.database, this);
  public readonly schedulePayments = new SchedulePaymentsStore(this.database, this);
  public readonly settings = new SettingsStore(this.database);
  public readonly copies = new CopiesStore(this.database);
  public readonly autoBudgetRuns = new AutoBudgetRunsStore(this.database);
  public readonly accessTokens = new AccessTokensStore(this.database);
  public readonly history = new HistoryStore(this.database);
  public readonly scenarios = new ScenariosStore(this.database);
  public readonly receivedChanges = new ReceivedChangesStore(this.database);

  public runAtOnce<Value>(work: (repository: Repository) => Promise<Value>): Promise<Value> {
    return this.database.transaction(async (tx) => {
      await waitForOtherWrites(tx);
      return work(new Repository(tx));
    });
  }

  public changeSetting<Value>(key: string, change: (saved: Value | null) => Value): Promise<void> {
    return this.runAtOnce(async ({ settings }) => settings.setSetting(key, change(await settings.getSetting<Value>(key))));
  }
}
