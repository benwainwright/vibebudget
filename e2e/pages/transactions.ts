import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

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
    return this.page.getByText('No transactions.');
  }

  public get chosen(): Locator {
    return this.page.getByRole('toolbar', { name: 'Chosen transactions' });
  }

  public async goto(accountId?: string) {
    await this.page.goto(accountId ? `/transactions?accountId=${accountId}` : '/transactions');
  }

  public async typeSearch(text: string) {
    await this.search.pressSequentially(text);
  }

  public async pickSuggestion(label: string) {
    await this.suggestions.filter({ has: this.page.getByText(label, { exact: true }) }).click();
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
    await this.transaction(payee).locator('.c-amt').click();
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
    await this.transaction(payee)
      .getByRole('link', { name: `Open ${payee} in Payees` })
      .click();
  }

  public note(payee: string): Locator {
    return this.transaction(payee).getByTestId('note');
  }

  public tag(payee: string, tag: string): Locator {
    return this.transaction(payee).getByRole('button', { name: `Show transactions tagged ${tag}` });
  }

  public pending(payee: string): Locator {
    return this.page.getByTestId(`pending-${payee}`);
  }

  public async settle(payee: string) {
    await this.pending(payee)
      .getByRole('button', { name: `Settle ${payee} now` })
      .click();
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

  public async menu(payee: string, item: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `More for ${payee}` })
      .click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  public async delete(payee: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `Delete ${payee}` })
      .click();
    await this.page.getByRole('button', { name: 'Delete', exact: true }).click();
  }

  public async choose(payee: string) {
    await this.transaction(payee).getByLabel(`Choose ${payee}`).check();
  }

  public async editChosen(change: { category?: string; tags?: string[] }) {
    await this.chosen.getByRole('button', { name: 'Edit' }).click();
    const form = this.page.getByRole('form', { name: 'Edit transactions' });
    if (change.category) {
      await form.getByLabel('Category').pressSequentially(change.category.slice(0, 4));
      await this.option(change.category).click();
    }
    for (const tag of change.tags ?? []) {
      await form.getByLabel('Add tags').pressSequentially(tag);
      await form.getByLabel('Add tags').press('Enter');
    }
    if (change.tags) await form.getByText('Only what you fill in changes').click();
    await form.getByRole('button', { name: /^Change \d+ transactions?$/ }).click();
    await expect(form).toBeHidden();
  }

  public async deleteChosen() {
    await this.chosen.getByRole('button', { name: 'Delete' }).click();
    await this.page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click();
  }

  public async edit(payee: string, change: { payee?: string; amount?: string; note?: string; tags?: string[] }) {
    await this.menu(payee, 'Edit');
    const form = this.page.getByRole('form', { name: 'Edit transaction' });
    if (change.payee) await form.getByLabel('Payee').fill(change.payee);
    if (change.amount) await form.getByLabel('Amount').fill(change.amount);
    if (change.note) await form.getByPlaceholder('Anything you want to remember about this').fill(change.note);
    for (const tag of change.tags ?? []) {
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
      if (part.category)
        await this.pick({
          within: form.getByTestId(`split-${String(index)}`),
          label: `Category ${String(index + 1)}`,
          name: part.category,
        });
      await form.getByLabel(`Amount ${String(index + 1)}`).fill(part.amount);
    }
    await expect(form.getByTestId('split-left')).toContainText('All allocated');
    await form.getByRole('button', { name: 'Save split' }).click();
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
    await this.menu(payee, 'Schedule this');
    const form = this.page.getByRole('form', { name: 'Scheduled transaction' });
    await form.getByLabel('Name').fill(name);
    return form;
  }

  public async ruleFrom(payee: string) {
    await this.menu(payee, 'Create a rule from this');
    const dialog = this.dialog('Create a rule');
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

type Entry = { amount: string; payee: string; category: string; search?: string };

export class AddTransactionPage extends Component {
  public get amount(): Locator {
    return this.page.getByLabel('Amount', { exact: true });
  }

  public get payee(): Locator {
    return this.page.getByLabel('Paid to', { exact: true });
  }

  public get categoryButton(): Locator {
    return this.page.getByRole('button', { name: 'Category', exact: true });
  }

  public get splitLeft(): Locator {
    return this.page.getByTestId('split-left');
  }

  public categoryOption(name: string): Locator {
    return this.page.getByRole('option', { name: new RegExp(`^${name}`) });
  }

  public async searchCategories(button: string, search: string) {
    await this.page.getByRole('button', { name: button, exact: true }).click();
    await this.page.getByLabel('Search categories').fill(search);
  }

  public async chooseCategory(name: string, { button = 'Category', search = name.slice(0, 3).toLowerCase() } = {}) {
    await this.searchCategories(button, search);
    await this.categoryOption(name).click();
  }

  public async paidIn() {
    await this.page.getByText('Paid in', { exact: true }).click();
  }

  public async fill({ amount, payee, category, search }: Entry) {
    await this.amount.fill(amount);
    await this.payee.fill(payee);
    await this.chooseCategory(category, search ? { search } : {});
  }

  public async closed() {
    await this.page.getByRole('dialog').waitFor({ state: 'detached' });
  }

  public async submit() {
    await this.dialog('Add a transaction').getByRole('button', { name: 'Add transaction' }).click();
  }

  public async split() {
    await this.page.getByRole('button', { name: 'Split between categories or payees' }).click();
  }

  public partAmount(part: number): Locator {
    return this.page.getByLabel(`Amount for part ${String(part)}`);
  }

  public partPayee(part: number): Locator {
    return this.page.getByLabel(`Paid to, for part ${String(part)}`);
  }

  public async pairWithBank() {
    await this.page.getByRole('button', { name: 'Pair with the bank’s transaction' }).click();
  }
}
