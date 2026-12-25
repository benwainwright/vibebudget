import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import type { Api } from '../support.ts';
import { AccountsPage } from './accounts.ts';
import { BudgetPage } from './budget.ts';
import { DataPage } from './data.ts';
import { AutoBudgetPage } from './autobudget.ts';
import { CategorisePage, ComingUpPage, CoverPage, HomePage } from './home.ts';
import { PayeesPage } from './payees.ts';
import { PotPage, PotSettingsPage } from './pots.ts';
import { ReportsPage } from './reports.ts';
import { RulesPage } from './rules.ts';
import { ScenarioEditor } from './scenario.ts';
import { ScheduledPage } from './scheduled.ts';
import { Shell, SignInPage } from './shell.ts';
import { AccountPage, UsersPage } from './users.ts';
import { AddTransactionPage, TransactionsPage } from './transactions.ts';

export class App {
  public readonly shell: Shell;
  public readonly signIn: SignInPage;
  public readonly home: HomePage;
  public readonly comingUp: ComingUpPage;
  public readonly cover: CoverPage;
  public readonly categorise: CategorisePage;
  public readonly autoBudget: AutoBudgetPage;
  public readonly budget: BudgetPage;
  public readonly accounts: AccountsPage;
  public readonly transactions: TransactionsPage;
  public readonly newTransactionPath: AddTransactionPage;
  public readonly rules: RulesPage;
  public readonly scheduled: ScheduledPage;
  public readonly reports: ReportsPage;
  public readonly scenario: ScenarioEditor;
  public readonly data: DataPage;
  public readonly payees: PayeesPage;
  public readonly pot: PotPage;
  public readonly potSettings: PotSettingsPage;
  public readonly users: UsersPage;
  public readonly account: AccountPage;

  public constructor(public readonly page: Page) {
    this.shell = new Shell(page);
    this.users = new UsersPage(page);
    this.account = new AccountPage(page);
    this.signIn = new SignInPage(page);
    this.home = new HomePage(page);
    this.comingUp = new ComingUpPage(page);
    this.cover = new CoverPage(page);
    this.categorise = new CategorisePage(page);
    this.autoBudget = new AutoBudgetPage(page);
    this.budget = new BudgetPage(page);
    this.accounts = new AccountsPage(page);
    this.transactions = new TransactionsPage(page);
    this.newTransactionPath = new AddTransactionPage(page);
    this.rules = new RulesPage(page);
    this.scheduled = new ScheduledPage(page);
    this.reports = new ReportsPage(page);
    this.scenario = new ScenarioEditor(page);
    this.data = new DataPage(page);
    this.payees = new PayeesPage(page);
    this.pot = new PotPage(page);
    this.potSettings = new PotSettingsPage(page);
  }

  public static async open(browser: Browser): Promise<App> {
    return new App(await browser.newPage());
  }

  public static async signedIn({
    browser,
    api,
    options = {},
  }: {
    browser: Browser;
    api: Api;
    options?: BrowserContextOptions;
  }): Promise<App> {
    const context = await browser.newContext(options);
    await context.addInitScript((token) => {
      if (sessionStorage.getItem('e2e.started')) {
        return;
      }

      sessionStorage.setItem('e2e.started', '1');
      localStorage.setItem('budget.token', token);
    }, api.token);
    return new App(await context.newPage());
  }

  public async reload() {
    await this.page.reload();
  }

  public async close() {
    await this.page.context().close();
  }
}
