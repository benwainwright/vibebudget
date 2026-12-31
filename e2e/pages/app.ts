import { expect, type Page } from '@playwright/test';
import { stopMeasuring } from '#e2e/measure-coverage.ts';
import { AccountsPage } from './accounts.ts';
import { BudgetPage } from './budget.ts';
import { DataPage } from './data.ts';
import { AutoBudgetPage } from './autobudget.ts';
import { CategorisePage } from './categorise.ts';
import { ComingUpPage } from './coming-up.ts';
import { CoverPage } from './cover.ts';
import { HomePage } from './home.ts';
import { NotificationsPage } from './notifications.ts';
import { Offline } from './offline.ts';
import { PayeesPage } from './payees.ts';
import { PotPage } from './pot.ts';
import { PotSettingsPage } from './pot-settings.ts';
import { ReportsPage } from './reports.ts';
import { ReviewPage } from './review.ts';
import { RulesPage } from './rules.ts';
import { ScenarioEditor } from './scenario.ts';
import { ScheduledPage } from './scheduled.ts';
import { ConnectPage } from './connect.ts';
import { Shell } from './shell.ts';
import { SignInPage } from './sign-in.ts';
import { AccountPage } from './account.ts';
import { UsersPage } from './users.ts';
import { AddTransactionPage } from './add-transaction.ts';
import { TransactionsPage } from './transactions.ts';

export class App {
  public constructor(public readonly page: Page) {}

  public get shell(): Shell {
    return new Shell(this.page);
  }

  public get signIn(): SignInPage {
    return new SignInPage(this.page);
  }

  public get home(): HomePage {
    return new HomePage(this.page);
  }

  public get comingUp(): ComingUpPage {
    return new ComingUpPage(this.page);
  }

  public get review(): ReviewPage {
    return new ReviewPage(this.page);
  }

  public get cover(): CoverPage {
    return new CoverPage(this.page);
  }

  public get categorise(): CategorisePage {
    return new CategorisePage(this.page);
  }

  public get autoBudget(): AutoBudgetPage {
    return new AutoBudgetPage(this.page);
  }

  public get budget(): BudgetPage {
    return new BudgetPage(this.page);
  }

  public get accounts(): AccountsPage {
    return new AccountsPage(this.page);
  }

  public get transactions(): TransactionsPage {
    return new TransactionsPage(this.page);
  }

  public get newTransaction(): AddTransactionPage {
    return new AddTransactionPage(this.page);
  }

  public get rules(): RulesPage {
    return new RulesPage(this.page);
  }

  public get scheduled(): ScheduledPage {
    return new ScheduledPage(this.page);
  }

  public get reports(): ReportsPage {
    return new ReportsPage(this.page);
  }

  public get scenario(): ScenarioEditor {
    return new ScenarioEditor(this.page);
  }

  public get data(): DataPage {
    return new DataPage(this.page);
  }

  public get notifications(): NotificationsPage {
    return new NotificationsPage(this.page);
  }

  public get offline(): Offline {
    return new Offline(this.page);
  }

  public get payees(): PayeesPage {
    return new PayeesPage(this.page);
  }

  public get pot(): PotPage {
    return new PotPage(this.page);
  }

  public get potSettings(): PotSettingsPage {
    return new PotSettingsPage(this.page);
  }

  public get users(): UsersPage {
    return new UsersPage(this.page);
  }

  public get connect(): ConnectPage {
    return new ConnectPage(this.page);
  }

  public get account(): AccountPage {
    return new AccountPage(this.page);
  }

  public async sidewaysOverflow(path: string): Promise<number> {
    await this.page.goto(path);
    await expect(this.page.getByRole('heading').first()).toBeVisible();
    await expect(this.page.locator('.ant-spin-spinning, .ant-skeleton')).toHaveCount(0);
    return this.page.evaluate<number>('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  }

  public async reload() {
    await this.page.reload();
  }

  public async close() {
    await stopMeasuring(this.page);
    await this.page.context().close();
  }
}
