import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class HomePage extends Component {
  public async goto() {
    await this.page.goto('/');
  }

  public get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Home' });
  }

  public async add() {
    await this.page.getByRole('link', { name: 'Add a transaction' }).click();
  }

  public sections() {
    return this.page.locator('[data-section]').evaluateAll((all) => all.map((section) => section.getAttribute('data-section')));
  }

  public get waiting(): Locator {
    return this.page.getByTestId('waiting-for-bank');
  }

  public waitingFor(payee: string): Locator {
    return this.waiting.getByTestId(`waiting-${payee}`);
  }

  public async openWaiting(payee: string) {
    await this.waitingFor(payee).click();
  }

  public async pairWith(payee: string) {
    await this.page.getByTestId(`option-${payee}`).click();
  }

  public async pairWithPending(payee: string) {
    await this.page.getByTestId(`pending-option-${payee}`).click();
  }

  public async notFromBank() {
    await this.page.getByRole('button', { name: 'Not from the bank' }).click();
  }

  public async deleteWaiting() {
    await this.page.getByRole('button', { name: 'Delete', exact: true }).click();
    await this.page.locator('.ant-popconfirm').getByRole('button', { name: 'Delete', exact: true }).click();
  }

  public suggestion(name: string): Locator {
    return this.page.getByTestId(`suggestion-${name}`);
  }

  public async dismissSuggestion(name: string) {
    await this.suggestion(name)
      .getByRole('button', { name: `Dismiss ${name}` })
      .click();
  }

  public get recent(): Locator {
    return this.page.getByTestId('recent');
  }

  public recentOne(payee: string): Locator {
    return this.recent.getByTestId(`recent-${payee}`);
  }

  public get toCategorise(): Locator {
    return this.recent.getByRole('link', { name: /^Categorise / });
  }

  public async editRecent(payee: string, { name, category }: { name: string; category: string }) {
    await this.recentOne(payee)
      .getByRole('button', { name: `Edit ${payee}` })
      .click();
    const panel = this.dialog('Edit transaction');
    await panel.getByLabel('Payee').fill(name);
    await this.pick({ within: panel, label: 'Category', name: category });
    await panel.getByRole('button', { name: 'Save' }).click();
  }

  public async categorise(payee: string) {
    await this.recent.getByRole('link', { name: `Categorise ${payee}` }).click();
  }

  public get upcoming(): Locator {
    return this.page.getByTestId('upcoming');
  }

  public async viewAllUpcoming() {
    await this.page.getByRole('link', { name: 'View all' }).click();
  }

  public async openOverdue(name: string) {
    await this.upcoming.getByRole('button', { name: `Match or dismiss ${name}` }).click();
  }

  public async matchOverdue(name: string, payee: string) {
    await this.dialog(`Overdue: ${name}`).getByTestId(`option-${payee}`).click();
  }

  public async dismissOverdue(name: string) {
    await this.dialog(`Overdue: ${name}`)
      .getByRole('button', { name: /^Dismiss/ })
      .click();
  }

  public async changeUpcoming(name: string, { date, onTop, category }: { date: string; onTop: string; category: string }) {
    await this.upcoming.getByRole('button', { name: `Change ${name}` }).click();
    const sheet = this.dialog(`Change ${name}`);
    await sheet.getByLabel('Date').fill(date);
    await sheet.getByRole('button', { name: 'Split it' }).click();
    await sheet.getByLabel('Part 1 amount').fill(onTop);
    await sheet.getByRole('button', { name: /On top of the usual/ }).click();
    await this.pick({ within: sheet, label: 'Part 1 goes to', name: category });
    await sheet.getByRole('button', { name: 'Save for this payment' }).click();
  }

  public get forecast(): Locator {
    return this.page.getByTestId('forecast-summary');
  }

  public async cover(category: string) {
    await this.overspent.getByRole('link', { name: `Cover ${category}` }).click();
  }

  public get overspent(): Locator {
    return this.page.getByTestId('overspent');
  }

  public get budgetSummary(): Locator {
    return this.page.getByTestId('budget-summary');
  }

  public summaryOf(category: string): Locator {
    return this.budgetSummary.getByTestId(`summary-${category}`);
  }

  public get accounts(): Locator {
    return this.page.getByRole('table', { name: 'On budget accounts' });
  }

  public get customiser(): Locator {
    return this.dialog('Customise the home page');
  }

  public async customise() {
    await this.page.getByRole('button', { name: 'Customise' }).click();
  }

  public async chooseSummaryCategories(names: string[]) {
    await this.page.getByRole('button', { name: 'Choose categories' }).click();
    await this.customiser.getByLabel('Categories in the budget summary').click();
    for (const name of names) await this.page.locator('.ant-select-dropdown:visible').getByText(name, { exact: true }).click();
    await this.page.keyboard.press('Escape');
  }

  public async toggleSection(name: string) {
    await this.customiser.getByLabel(`Show ${name}`).click();
  }

  public async moveSectionUp(name: string) {
    await this.dragUp(this.customiser, name);
  }

  public async closeCustomiser() {
    await this.customiser.getByRole('button', { name: 'Close' }).click();
  }
}

export class ComingUpPage extends HomePage {
  public override get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Coming up' });
  }

  public override get upcoming(): Locator {
    return this.page.getByTestId('coming-up');
  }

  public async show(period: string) {
    await this.pick({ within: this.page, label: 'Show', name: period });
  }

  public async between(from: string, to: string) {
    await this.page.getByLabel('To', { exact: true }).fill(to);
    await this.page.getByLabel('From', { exact: true }).fill(from);
  }
}

export class CoverPage extends Component {
  public get need(): Locator {
    return this.page.getByTestId('cover-need');
  }

  public get amount(): Locator {
    return this.page.getByLabel('Amount to move');
  }

  public groups(): Promise<string[]> {
    return this.page.getByRole('list', { name: 'Take it from' }).locator('.picker-group').allTextContents();
  }

  public async takeFrom(name: string) {
    await this.source(name).click();
  }

  public source(name: string): Locator {
    return this.page.getByRole('button', { name: `Take it from ${name}` });
  }
}

export class CategorisePage extends Component {
  public panel(payee: string | RegExp): Locator {
    return this.page.getByRole('dialog', { name: typeof payee === 'string' ? `Categorise ${payee}` : payee });
  }

  public get item(): Locator {
    return this.page.getByTestId('categorise-item');
  }

  public get search(): Locator {
    return this.page.getByLabel('Find a category');
  }

  public choice(name: string): Locator {
    return this.page.getByRole('button', { name: `Put it in ${name}` });
  }

  public async skip() {
    await this.page.getByRole('button', { name: 'Skip this one' }).click();
  }
}
