import { hasText } from '@budget/core';
import { expect, type Locator, type Page } from '@playwright/test';
import { Component } from './component.ts';

const PHONE_BELOW = 768;

const isOnPhone = (page: Page) => page.evaluate((limit) => innerWidth < limit, PHONE_BELOW);

export class TransactionsPage extends Component {
  public get search(): Locator {
    return this.page.getByRole('combobox', { name: 'Search transactions' });
  }

  public get suggestions(): Locator {
    return this.page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');
  }

  public get transactions(): Locator {
    return this.page.getByTestId(/^transaction-/);
  }

  public get collapsedTransfers(): Locator {
    return this.page.getByTestId(/^transfers-/);
  }

  public get collapseTransfers(): Locator {
    return this.page.getByRole('switch', { name: 'Collapse transfers' });
  }

  public get balances(): Locator {
    return this.page.getByTestId('balance');
  }

  public get empty(): Locator {
    return this.page.getByText(/^No transactions match /);
  }

  public get chosen(): Locator {
    return this.page.getByRole('toolbar', { name: 'Chosen transactions' });
  }

  public suggestion(label: string): Locator {
    return this.suggestions.filter({ has: this.page.getByText(label, { exact: true }) });
  }

  public async openOptions() {
    await this.page.getByRole('button', { name: 'List options' }).click();
  }

  public async goto(accountId?: string) {
    await this.page.goto(hasText(accountId) ? `/transactions?accountId=${accountId}` : '/transactions');
  }

  public async typeSearch(text: string) {
    await this.search.pressSequentially(text);
  }

  public async pickSuggestion(label: string) {
    await this.suggestion(label).click();
  }

  public transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }

  public payees() {
    return this.names(this.page, 'transaction-');
  }

  public category(payee: string): Locator {
    return this.transaction(payee).getByLabel(`Category for ${payee}`);
  }

  public async categorise(payee: string, category: string) {
    await this.category(payee).click();
    await this.option(category).click();
  }

  public async pressRow(payee: string) {
    await this.transaction(payee)
      .getByRole('cell', { name: /^[-+]?£/ })
      .first()
      .click();
  }

  public ticked(payee: string): Locator {
    return this.transaction(payee).getByRole('checkbox', { name: `Choose ${payee}` });
  }

  public async showPayee(payee: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `Show only ${payee}` })
      .click();
  }

  public async openPayee(payee: string) {
    await this.menu(payee, `Open ${payee} in Payees`);
  }

  public async tagPayee(payee: string, tag: string) {
    await this.menu(payee, `Tag ${payee}`);
    const panel = this.dialog(`Tag ${payee}`);
    const box = panel.getByLabel(`Tags for ${payee}`, { exact: true });
    await expect(box).toBeFocused();
    await box.fill(tag);
    await box.press('Enter');
    await expect(panel.getByText('Saved')).toBeVisible();
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toBeHidden();
  }

  public note(payee: string): Locator {
    return this.transaction(payee).getByTestId('note');
  }

  public tag(payee: string, tag: string): Locator {
    return this.transaction(payee).getByRole('button', { name: `Show transactions tagged ${tag}` });
  }

  public payeeTag(payee: string, tag: string): Locator {
    return this.transaction(payee).getByRole('button', { name: `Show transactions with a payee tagged ${tag}` });
  }

  public pending(payee: string): Locator {
    return this.page.getByTestId(`pending-${payee}`);
  }

  public async settle(payee: string) {
    await this.pending(payee).click({ button: 'right' });
    await this.page.getByRole('menuitem', { name: 'Settle now' }).click();
  }

  public pendingCategory(payee: string): Locator {
    return this.pending(payee).getByLabel(`Category for pending ${payee}`);
  }

  public async categorisePending(payee: string, category: string) {
    await this.pendingCategory(payee).click();
    await this.option(category).click();
  }

  public async add() {
    await this.page.getByRole('button', { name: 'Add transaction' }).click();
  }

  public async openMenu(payee: string) {
    const row = this.transaction(payee);
    if (await isOnPhone(this.page)) {
      await row.getByRole('button', { name: `More for ${payee}` }).click();
    } else {
      await row.getByRole('cell', { name: /£/ }).first().click({ button: 'right' });
    }
  }

  public async menu(payee: string, item: string) {
    await this.openMenu(payee);
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  public async delete(payee: string) {
    await this.menu(payee, 'Delete');
    await this.dialog(`Delete ${payee}?`).getByRole('button', { name: 'Delete', exact: true }).click();
  }

  public async choose(payee: string) {
    await this.transaction(payee).getByLabel(`Choose ${payee}`).check();
  }

  public async editChosen({ category, tags = [] }: { category?: string; tags?: string[] }) {
    await this.chosen.getByRole('button', { name: 'Edit' }).click();
    const form = this.page.getByRole('form', { name: 'Edit transactions' });
    if (hasText(category)) {
      await form.getByLabel('Category').pressSequentially(category.slice(0, 4));
      await this.option(category).click();
    }
    for (const tag of tags) {
      await form.getByLabel('Add tags').pressSequentially(tag);
      await form.getByLabel('Add tags').press('Enter');
    }
    if (tags.length > 0) {
      await form.getByText('Only what you fill in changes').click();
    }
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toBeHidden();
  }

  public async deleteChosen() {
    await this.chosen.getByRole('button', { name: 'Delete' }).click();
    await this.page
      .getByRole('dialog', { name: /^Delete / })
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
  }

  public async edit(payee: string, { tags = [], ...change }: { payee?: string; amount?: string; note?: string; tags?: string[] }) {
    await this.menu(payee, 'Edit');
    const form = this.page.getByRole('form', { name: 'Edit transaction' });
    if (hasText(change.payee)) {
      await form.getByLabel('Payee').fill(change.payee);
    }
    if (hasText(change.amount)) {
      await form.getByLabel('Amount').fill(change.amount);
    }
    if (hasText(change.note)) {
      await form.getByPlaceholder('Anything you want to remember about this').fill(change.note);
    }
    for (const tag of tags) {
      await form.getByLabel('Tags').pressSequentially(tag);
      await form.getByLabel('Tags').press('Enter');
    }
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toBeHidden();
  }

  public async split(payee: string, parts: { amount: string; category?: string }[]) {
    await this.menu(payee, 'Split across categories');
    const form = this.page.getByRole('form', { name: 'Split' });
    for (const [index, part] of parts.entries()) {
      const number = String(index + 1);
      if (hasText(part.category)) {
        await this.pick({ within: form.getByTestId(`part-${number}`), label: `Category ${number}`, name: part.category });
      }
      if (index < parts.length - 1) {
        await form.getByLabel(`Amount ${number}`).fill(part.amount);
      } else {
        await expect(form.getByLabel(`Amount ${number}`)).toHaveValue(part.amount);
      }
    }
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form).toBeHidden();
  }

  public async undoSplit(payee: string) {
    await this.menu(payee, 'Split across categories');
    const form = this.page.getByRole('form', { name: 'Split' });
    await form.getByRole('button', { name: 'Undo split' }).click();
    await expect(form).toBeHidden();
  }

  public async whyCategory(payee: string): Promise<Locator> {
    await this.menu(payee, 'Why this category?');
    await this.settled();
    return this.page.getByRole('dialog');
  }

  public async schedule(payee: string, name: string): Promise<Locator> {
    await this.menu(payee, 'Add scheduled payment');
    const form = this.page.getByRole('form', { name: 'Scheduled payment' });
    await form.getByLabel('Name').fill(name);
    return form;
  }

  public async ruleFrom(payee: string) {
    await this.menu(payee, 'Add rule');
    const dialog = this.dialog('Add rule');
    return { dialog, statement: dialog.getByRole('combobox', { name: 'Rule' }) };
  }

  public async clearSearch() {
    await this.search.fill('');
    await this.search.press('Enter');
  }

  public async sortBy(column: string) {
    await this.page.getByRole('button', { name: `Sort by ${column}` }).click();
  }
}
