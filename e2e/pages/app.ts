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

/**
 * The app in one browser page, with a page object for each of its pages.
 * Tests act on the app through these, rather than finding what's on the
 * page themselves, so a change to how a page looks means changing one place.
 */
export class App {
  readonly shell: Shell;
  readonly signIn: SignInPage;
  readonly home: HomePage;
  readonly comingUp: ComingUpPage;
  readonly cover: CoverPage;
  readonly categorise: CategorisePage;
  readonly autoBudget: AutoBudgetPage;
  readonly budget: BudgetPage;
  readonly accounts: AccountsPage;
  readonly transactions: TransactionsPage;
  readonly addTransaction: AddTransactionPage;
  readonly rules: RulesPage;
  readonly scheduled: ScheduledPage;
  readonly reports: ReportsPage;
  readonly scenario: ScenarioEditor;
  readonly data: DataPage;
  readonly payees: PayeesPage;
  readonly pot: PotPage;
  readonly potSettings: PotSettingsPage;
  readonly users: UsersPage;
  readonly account: AccountPage;

  constructor(readonly page: Page) {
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
    this.addTransaction = new AddTransactionPage(page);
    this.rules = new RulesPage(page);
    this.scheduled = new ScheduledPage(page);
    this.reports = new ReportsPage(page);
    this.scenario = new ScenarioEditor(page);
    this.data = new DataPage(page);
    this.payees = new PayeesPage(page);
    this.pot = new PotPage(page);
    this.potSettings = new PotSettingsPage(page);
  }

  /** The app in a new browser, before signing in. */
  static async open(browser: Browser): Promise<App> {
    return new App(await browser.newPage());
  }

  /** The app in a new browser, signed in as the test user without going through the sign-in page. */
  static async signedIn(browser: Browser, api: Api, options: BrowserContextOptions = {}): Promise<App> {
    const context = await browser.newContext(options);
    await context.addInitScript((token) => {
      if (!sessionStorage.getItem('e2e.started')) {
        sessionStorage.setItem('e2e.started', '1');
        localStorage.setItem('budget.token', token);
      }
    }, api.token);
    return new App(await context.newPage());
  }

  /** Reloads, as after the test changed data through the API. */
  async reload() {
    await this.page.reload();
  }

  async close() {
    await this.page.context().close();
  }
}
