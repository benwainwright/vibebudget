import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class HomePage extends Component {
  public get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Home' });
  }

  public get waiting(): Locator {
    return this.page.getByTestId('waiting-for-bank');
  }

  public get recent(): Locator {
    return this.page.getByTestId('recent');
  }

  public get toCategorise(): Locator {
    return this.recent.getByRole('link', { name: /^Categorise / });
  }

  public get upcoming(): Locator {
    return this.page.getByTestId('upcoming');
  }

  public get forecast(): Locator {
    return this.page.getByTestId('forecast-summary');
  }

  public get overspent(): Locator {
    return this.page.getByTestId('overspent');
  }

  public get runningOut(): Locator {
    return this.page.getByTestId('running-out');
  }

  public get budgetSummary(): Locator {
    return this.page.getByTestId('budget-summary');
  }

  public get summaryLink(): Locator {
    return this.page.locator('[data-section="summary"]').getByRole('link', { name: 'Go to Budget' });
  }

  public get accounts(): Locator {
    return this.page.getByRole('table', { name: 'On budget accounts' });
  }

  public get customiser(): Locator {
    return this.dialog('Customise the home page');
  }

  public async goto() {
    await this.page.goto('/');
  }

  public async add() {
    await this.page.getByRole('link', { name: 'Add transaction' }).click();
  }

  public sections() {
    return this.page.locator('[data-section]').evaluateAll((all) => all.map((section) => (section as HTMLElement).dataset['section']));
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

  public async notFromBank() {
    await this.page.getByRole('button', { name: 'Not from the bank' }).click();
  }

  public async deleteWaiting() {
    await this.page.getByRole('button', { name: 'Delete', exact: true }).click();
    await this.page
      .getByRole('dialog', { name: /^Delete / })
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
  }

  public suggestion(name: string): Locator {
    return this.page.getByTestId(`suggestion-${name}`);
  }

  public async dismissSuggestion(name: string) {
    await this.suggestion(name)
      .getByRole('button', { name: `Dismiss ${name}` })
      .click();
  }

  public priceRise(name: string): Locator {
    return this.page.getByTestId(`price-${name}`);
  }

  public async updatePrice(name: string) {
    await this.priceRise(name)
      .getByRole('button', { name: `Update amount of ${name}` })
      .click();
  }

  public async dismissPrice(name: string) {
    await this.priceRise(name)
      .getByRole('button', { name: `Dismiss ${name}` })
      .click();
  }

  public recentOne(payee: string): Locator {
    return this.recent.getByTestId(`recent-${payee}`);
  }

  public upcomingOne(name: string): Locator {
    return this.upcoming.getByTestId(`upcoming-${name}`);
  }

  public async heightOf(row: Locator): Promise<number | undefined> {
    const box = await row.boundingBox();
    return box?.height;
  }

  public async openRecent(payee: string) {
    await this.recentOne(payee)
      .getByRole('button', { name: `Edit ${payee}` })
      .click();
  }

  public async editRecent(payee: string, { name, category }: { name: string; category: string }) {
    await this.openRecent(payee);
    const panel = this.dialog(`Edit ${payee}`);
    await panel.getByLabel('Payee').fill(name);
    await panel.getByLabel('Payee').press('Tab');
    await this.pickCategory({ within: panel, label: 'Category', name: category });
    await panel.getByRole('button', { name: 'Save' }).click();
  }

  public async settleRecent(payee: string) {
    await this.recentOne(payee)
      .getByRole('button', { name: `Settle ${payee} now` })
      .click();
  }

  public async categorise(payee: string) {
    await this.recent.getByRole('link', { name: `Choose category for ${payee}` }).click();
  }

  public async viewAllTransactions() {
    await this.page.getByRole('link', { name: 'Go to Transactions' }).click();
  }

  public async viewAllUpcoming() {
    await this.page.getByRole('link', { name: 'Go to Coming up' }).click();
  }

  public async openOverdue(name: string) {
    await this.upcoming.getByRole('button', { name: `Match or dismiss ${name}` }).click();
  }

  public async matchOverdue(name: string, payee: string) {
    await this.dialog(`${name} is overdue`).getByTestId(`option-${payee}`).click();
  }

  public async dismissOverdue(name: string) {
    await this.dialog(`${name} is overdue`)
      .getByRole('button', { name: /^Dismiss/ })
      .click();
  }

  public async changeUpcoming(name: string, { date, onTop, category }: { date: string; onTop: string; category: string }) {
    await this.upcoming.getByRole('button', { name: `Change ${name}` }).click();
    const sheet = this.dialog(`Change ${name}`);
    await this.pickDate(sheet.getByLabel('Date'), date);
    await sheet.getByRole('button', { name: 'Split it' }).click();
    await sheet.getByLabel('Amount 1').fill(onTop);
    await sheet.getByRole('button', { name: /On top of the usual/ }).click();
    await this.pickCategory({ within: sheet, label: 'Category 1', name: category });
    await sheet.getByRole('button', { name: 'Save' }).click();
  }

  public async cover(category: string) {
    await this.overspent.getByRole('link', { name: `Cover ${category}` }).click();
  }

  public summaryOf(category: string): Locator {
    return this.budgetSummary.getByTestId(`summary-${category}`);
  }

  public async customise() {
    if (await this.customiser.isVisible()) {
      return;
    }
    await this.page.getByRole('button', { name: 'Customise' }).click();
  }

  public async chooseSummaryCategories(names: string[]) {
    await this.page.getByRole('button', { name: 'Choose categories' }).click();
    await this.customiser.getByLabel('Categories in the budget summary').click();
    for (const name of names) {
      await this.page.locator('.ant-select-dropdown:visible').getByText(name, { exact: true }).click();
    }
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
