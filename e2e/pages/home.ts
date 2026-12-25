import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class HomePage extends Component {
  async goto() {
    await this.page.goto('/');
  }

  get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Home' });
  }

  async add() {
    await this.page.getByRole('link', { name: 'Add a transaction' }).click();
  }

  sections() {
    return this.page.locator('[data-section]').evaluateAll((all) => all.map((section) => section.getAttribute('data-section')));
  }

  get waiting(): Locator {
    return this.page.getByTestId('waiting-for-bank');
  }

  waitingFor(payee: string): Locator {
    return this.waiting.getByTestId(`waiting-${payee}`);
  }

  async openWaiting(payee: string) {
    await this.waitingFor(payee).click();
  }

  async pairWith(payee: string) {
    await this.page.getByTestId(`option-${payee}`).click();
  }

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

  suggestion(name: string): Locator {
    return this.page.getByTestId(`suggestion-${name}`);
  }

  async dismissSuggestion(name: string) {
    await this.suggestion(name)
      .getByRole('button', { name: `Dismiss ${name}` })
      .click();
  }

  get recent(): Locator {
    return this.page.getByTestId('recent');
  }

  recentOne(payee: string): Locator {
    return this.recent.getByTestId(`recent-${payee}`);
  }

  get toCategorise(): Locator {
    return this.recent.getByRole('link', { name: /^Categorise / });
  }

  async editRecent(payee: string, { name, category }: { name: string; category: string }) {
    await this.recentOne(payee)
      .getByRole('button', { name: `Edit ${payee}` })
      .click();
    const panel = this.dialog('Edit transaction');
    await panel.getByLabel('Payee').fill(name);
    await this.pick({ within: panel, label: 'Category', name: category });
    await panel.getByRole('button', { name: 'Save' }).click();
  }

  async categorise(payee: string) {
    await this.recent.getByRole('link', { name: `Categorise ${payee}` }).click();
  }

  get upcoming(): Locator {
    return this.page.getByTestId('upcoming');
  }

  async viewAllUpcoming() {
    await this.page.getByRole('link', { name: 'View all' }).click();
  }

  async openOverdue(name: string) {
    await this.upcoming.getByRole('button', { name: `Match or dismiss ${name}` }).click();
  }

  async matchOverdue(name: string, payee: string) {
    await this.dialog(`Overdue: ${name}`).getByTestId(`option-${payee}`).click();
  }

  async dismissOverdue(name: string) {
    await this.dialog(`Overdue: ${name}`)
      .getByRole('button', { name: /^Dismiss/ })
      .click();
  }

  async changeUpcoming(name: string, { date, onTop, category }: { date: string; onTop: string; category: string }) {
    await this.upcoming.getByRole('button', { name: `Change ${name}` }).click();
    const sheet = this.dialog(`Change ${name}`);
    await sheet.getByLabel('Date').fill(date);
    await sheet.getByRole('button', { name: 'Split it' }).click();
    await sheet.getByLabel('Part 1 amount').fill(onTop);
    await sheet.getByRole('button', { name: /On top of the usual/ }).click();
    await this.pick({ within: sheet, label: 'Part 1 goes to', name: category });
    await sheet.getByRole('button', { name: 'Save for this payment' }).click();
  }

  get forecast(): Locator {
    return this.page.getByTestId('forecast-summary');
  }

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

  get customiser(): Locator {
    return this.dialog('Customise the home page');
  }

  async customise() {
    await this.page.getByRole('button', { name: 'Customise' }).click();
  }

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
    await this.customiser.getByRole('button', { name: 'Close' }).click();
  }
}

export class ComingUpPage extends HomePage {
  override get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Coming up' });
  }

  override get upcoming(): Locator {
    return this.page.getByTestId('coming-up');
  }

  async show(period: string) {
    await this.pick({ within: this.page, label: 'Show', name: period });
  }

  async between(from: string, to: string) {
    await this.page.getByLabel('To', { exact: true }).fill(to);
    await this.page.getByLabel('From', { exact: true }).fill(from);
  }
}

export class CoverPage extends Component {
  get need(): Locator {
    return this.page.getByTestId('cover-need');
  }

  get amount(): Locator {
    return this.page.getByLabel('Amount to move');
  }

  groups(): Promise<string[]> {
    return this.page.getByRole('list', { name: 'Take it from' }).locator('.picker-group').allTextContents();
  }

  async takeFrom(name: string) {
    await this.source(name).click();
  }

  source(name: string): Locator {
    return this.page.getByRole('button', { name: `Take it from ${name}` });
  }
}

export class CategorisePage extends Component {
  panel(payee: string | RegExp): Locator {
    return this.page.getByRole('dialog', { name: typeof payee === 'string' ? `Categorise ${payee}` : payee });
  }

  get item(): Locator {
    return this.page.getByTestId('categorise-item');
  }

  get search(): Locator {
    return this.page.getByLabel('Find a category');
  }

  choice(name: string): Locator {
    return this.page.getByRole('button', { name: `Put it in ${name}` });
  }

  async skip() {
    await this.page.getByRole('button', { name: 'Skip this one' }).click();
  }
}
