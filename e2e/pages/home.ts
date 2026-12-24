import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

/** The home page's sections, and arranging them. */
export class HomePage extends Component {
  async goto() {
    await this.page.goto('/');
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Home' });
  }

  /** The round button, on a phone, for adding a transaction. */
  async add() {
    await this.page.getByRole('link', { name: 'Add a transaction' }).click();
  }

  /** The sections shown, in order. */
  sections() {
    return this.page.locator('[data-section]').evaluateAll((all) => all.map((section) => section.getAttribute('data-section')));
  }

  /** Transactions added by hand, waiting for the bank's to pair with. */
  get waiting(): Locator {
    return this.page.getByTestId('waiting-for-bank');
  }

  waitingFor(payee: string): Locator {
    return this.waiting.getByTestId(`waiting-${payee}`);
  }

  /** Opens one waiting for the bank, to pair, keep or delete it. */
  async openWaiting(payee: string) {
    await this.waitingFor(payee).click();
  }

  /** Pairs the one open with a transaction from the bank. */
  async pairWith(payee: string) {
    await this.page.getByTestId(`option-${payee}`).click();
  }

  /** Pairs the one open with a card payment the bank hasn't settled yet. */
  async pairWithPending(payee: string) {
    await this.page.getByTestId(`pending-option-${payee}`).click();
  }

  async notFromBank() {
    await this.page.getByRole('button', { name: 'Not from the bank' }).click();
  }

  async deleteWaiting() {
    await this.page.getByRole('button', { name: 'Delete', exact: true }).click();
    await this.page.locator('.ant-popconfirm').getByRole('button', { name: 'Delete', exact: true }).click();
  }

  /** A payment seen often enough that the app suggests scheduling it. */
  suggestion(name: string): Locator {
    return this.page.getByTestId(`suggestion-${name}`);
  }

  async dismissSuggestion(name: string) {
    await this.suggestion(name)
      .getByRole('button', { name: `Dismiss ${name}` })
      .click();
  }

  /** The latest transactions in every account. */
  get recent(): Locator {
    return this.page.getByTestId('recent');
  }

  recentOne(payee: string): Locator {
    return this.recent.getByTestId(`recent-${payee}`);
  }

  /** Those of them with no category yet. */
  get toCategorise(): Locator {
    return this.recent.getByRole('link', { name: /^Categorise / });
  }

  /** Changes a recent transaction's payee and category. */
  async editRecent(payee: string, { name, category }: { name: string; category: string }) {
    await this.recentOne(payee)
      .getByRole('button', { name: `Edit ${payee}` })
      .click();
    const panel = this.dialog('Edit transaction');
    await panel.getByLabel('Payee').fill(name);
    await this.pick(panel, 'Category', category);
    await panel.getByRole('button', { name: 'Save' }).click();
  }

  /** Opens the panel for giving one a category. */
  async categorise(payee: string) {
    await this.recent.getByRole('link', { name: `Categorise ${payee}` }).click();
  }

  get upcoming(): Locator {
    return this.page.getByTestId('upcoming');
  }

  /** Opens the page of payments further ahead. */
  async viewAllUpcoming() {
    await this.page.getByRole('link', { name: 'View all' }).click();
  }

  /** Opens an overdue payment, to match it to a transaction or dismiss it. */
  async openOverdue(name: string) {
    await this.upcoming.getByRole('button', { name: `Match or dismiss ${name}` }).click();
  }

  /** Matches an overdue payment, open, with the transaction that paid it. */
  async matchOverdue(name: string, payee: string) {
    await this.dialog(`Overdue: ${name}`).getByTestId(`option-${payee}`).click();
  }

  async dismissOverdue(name: string) {
    await this.dialog(`Overdue: ${name}`)
      .getByRole('button', { name: /^Dismiss/ })
      .click();
  }

  /** Changes one payment that's coming up: its date, and an amount on top of the usual for another category. */
  async changeUpcoming(name: string, { date, onTop, category }: { date: string; onTop: string; category: string }) {
    await this.upcoming.getByRole('button', { name: `Change ${name}` }).click();
    const sheet = this.dialog(`Change ${name}`);
    await sheet.getByLabel('Date').fill(date);
    await sheet.getByRole('button', { name: 'Split it' }).click();
    await sheet.getByLabel('Part 1 amount').fill(onTop);
    await sheet.getByRole('button', { name: /On top of the usual/ }).click();
    await this.pick(sheet, 'Part 1 goes to', category);
    await sheet.getByRole('button', { name: 'Save for this payment' }).click();
  }

  get forecast(): Locator {
    return this.page.getByTestId('forecast-summary');
  }

  /** Opens the panel for covering an overspent category. */
  async cover(category: string) {
    await this.overspent.getByRole('link', { name: `Cover ${category}` }).click();
  }

  get overspent(): Locator {
    return this.page.getByTestId('overspent');
  }

  get budgetSummary(): Locator {
    return this.page.getByTestId('budget-summary');
  }

  summaryOf(category: string): Locator {
    return this.budgetSummary.getByTestId(`summary-${category}`);
  }

  get accounts(): Locator {
    return this.page.getByRole('table', { name: 'On budget accounts' });
  }

  /** The drawer for arranging the home page. */
  get customiser(): Locator {
    return this.dialog('Customise the home page');
  }

  async customise() {
    await this.page.getByRole('button', { name: 'Customise' }).click();
  }

  /** Chooses the categories the budget summary shows, from its own button. */
  async chooseSummaryCategories(names: string[]) {
    await this.page.getByRole('button', { name: 'Choose categories' }).click();
    await this.customiser.getByLabel('Categories in the budget summary').click();
    for (const name of names) await this.page.locator('.ant-select-dropdown:visible').getByText(name, { exact: true }).click();
    await this.page.keyboard.press('Escape');
  }

  async toggleSection(name: string) {
    await this.customiser.getByLabel(`Show ${name}`).click();
  }

  async moveSectionUp(name: string) {
    await this.dragUp(this.customiser, name);
  }

  async closeCustomiser() {
    // Its close button: Escape can arrive before the drawer listens for it.
    await this.customiser.getByRole('button', { name: 'Close' }).click();
  }
}

/** Scheduled payments further ahead than the home page shows. They're listed and changed as they are there. */
export class ComingUpPage extends HomePage {
  override get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Coming up' });
  }

  /** Every month's payments. */
  override get upcoming(): Locator {
    return this.page.getByTestId('coming-up');
  }

  async show(period: string) {
    await this.pick(this.page, 'Show', period);
  }

  async between(from: string, to: string) {
    await this.page.getByLabel('To', { exact: true }).fill(to);
    await this.page.getByLabel('From', { exact: true }).fill(from);
  }
}

/** The panel for covering a category, opened from a warning on the home page. */
export class CoverPage extends Component {
  /** What it's short of, and why. */
  get need(): Locator {
    return this.page.getByTestId('cover-need');
  }

  get amount(): Locator {
    return this.page.getByLabel('Amount to move');
  }

  /** The groups money could come from, in the order listed. */
  groups(): Promise<string[]> {
    return this.page.getByRole('list', { name: 'Take it from' }).locator('.picker-group').allTextContents();
  }

  /** Moves the money from a category, or from Ready to Assign. */
  async takeFrom(name: string) {
    await this.source(name).click();
  }

  /** A category the money could come from; its description says what taking it would do to its bills. */
  source(name: string): Locator {
    return this.page.getByRole('button', { name: `Take it from ${name}` });
  }
}

/** The panel for giving the home page's transactions a category, one after another. */
export class CategorisePage extends Component {
  /** The panel, for one transaction or whichever is next. */
  panel(payee: string | RegExp): Locator {
    return this.page.getByRole('dialog', { name: typeof payee === 'string' ? `Categorise ${payee}` : payee });
  }

  /** The transaction being categorised: its amount, date and account, and how many there are. */
  get item(): Locator {
    return this.page.getByTestId('categorise-item');
  }

  get search(): Locator {
    return this.page.getByLabel('Find a category');
  }

  /** A category to put it in; its description says what that would leave. */
  choice(name: string): Locator {
    return this.page.getByRole('button', { name: `Put it in ${name}` });
  }

  async skip() {
    await this.page.getByRole('button', { name: 'Skip this one' }).click();
  }
}
