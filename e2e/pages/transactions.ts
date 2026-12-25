import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class TransactionsPage extends Component {
  async goto(accountId?: string) {
    await this.page.goto(accountId ? `/transactions?accountId=${accountId}` : '/transactions');
  }

  get search(): Locator {
    return this.page.getByRole('combobox', { name: 'Search transactions' });
  }

  get suggestions(): Locator {
    return this.page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');
  }

  async typeSearch(text: string) {
    await this.search.pressSequentially(text);
  }

  async pickSuggestion(label: string) {
    await this.suggestions.filter({ has: this.page.getByText(label, { exact: true }) }).click();
  }

  transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }

  get transactions(): Locator {
    return this.page.getByTestId(/^transaction-/);
  }

  payees() {
    return this.names(this.page, 'transaction-');
  }

  get collapsedTransfers(): Locator {
    return this.page.getByTestId(/^transfers-/);
  }

  get collapseTransfers(): Locator {
    return this.page.getByRole('switch', { name: 'Collapse transfers' });
  }

  category(payee: string): Locator {
    return this.transaction(payee).getByLabel(`Category for ${payee}`);
  }

  async categorise(payee: string, category: string) {
    await this.category(payee).click();
    await this.option(category).click();
  }

  async pressRow(payee: string) {
    await this.transaction(payee).locator('.c-amt').click();
  }

  ticked(payee: string): Locator {
    return this.transaction(payee).getByRole('checkbox', { name: `Choose ${payee}` });
  }

  async showPayee(payee: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `Show only ${payee}` })
      .click();
  }

  async openPayee(payee: string) {
    await this.transaction(payee)
      .getByRole('link', { name: `Open ${payee} in Payees` })
      .click();
  }

  note(payee: string): Locator {
    return this.transaction(payee).getByTestId('note');
  }

  tag(payee: string, tag: string): Locator {
    return this.transaction(payee).getByRole('button', { name: `Show transactions tagged ${tag}` });
  }

  pending(payee: string): Locator {
    return this.page.getByTestId(`pending-${payee}`);
  }

  async settle(payee: string) {
    await this.pending(payee)
      .getByRole('button', { name: `Settle ${payee} now` })
      .click();
  }

  pendingCategory(payee: string): Locator {
    return this.pending(payee).getByLabel(`Category for pending ${payee}`);
  }

  async categorisePending(payee: string, category: string) {
    await this.pendingCategory(payee).click();
    await this.option(category).click();
  }

  get balances(): Locator {
    return this.page.getByTestId('balance');
  }

  get empty(): Locator {
    return this.page.getByText('No transactions.');
  }

  async add() {
    await this.page.getByRole('button', { name: 'Add transaction' }).click();
  }

  async menu(payee: string, item: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `More for ${payee}` })
      .click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  async delete(payee: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `Delete ${payee}` })
      .click();
    await this.page.getByRole('button', { name: 'Delete', exact: true }).click();
  }

  async choose(payee: string) {
    await this.transaction(payee).getByLabel(`Choose ${payee}`).check();
  }

  get chosen(): Locator {
    return this.page.getByRole('toolbar', { name: 'Chosen transactions' });
  }

  async editChosen(change: { category?: string; tags?: string[] }) {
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

  async deleteChosen() {
    await this.chosen.getByRole('button', { name: 'Delete' }).click();
    await this.page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click();
  }

  async edit(payee: string, change: { payee?: string; amount?: string; note?: string; tags?: string[] }) {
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

  async split(payee: string, parts: { amount: string; category?: string }[]) {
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

  async undoSplit(payee: string) {
    await this.menu(payee, 'Split across categories');
    const form = this.page.getByRole('form', { name: 'Split' });
    await form.getByRole('button', { name: 'Undo split' }).click();
    await expect(form).toBeHidden();
  }

  async whyCategory(payee: string): Promise<Locator> {
    await this.menu(payee, 'Why this category?');
    await this.settled();
    return this.page.getByRole('dialog');
  }

  async schedule(payee: string, name: string): Promise<Locator> {
    await this.menu(payee, 'Schedule this');
    const form = this.page.getByRole('form', { name: 'Scheduled transaction' });
    await form.getByLabel('Name').fill(name);
    return form;
  }

  async ruleFrom(payee: string) {
    await this.menu(payee, 'Create a rule from this');
    const dialog = this.dialog('Create a rule');
    return { dialog, statement: dialog.getByRole('combobox', { name: 'Rule' }) };
  }

  async clearSearch() {
    await this.search.fill('');
    await this.search.press('Enter');
  }

  async sortBy(column: string) {
    await this.page.getByRole('button', { name: `Sort by ${column}` }).click();
  }
}

type Entry = { amount: string; payee: string; category: string; search?: string };

export class AddTransactionPage extends Component {
  get amount(): Locator {
    return this.page.getByLabel('Amount', { exact: true });
  }

  get payee(): Locator {
    return this.page.getByLabel('Paid to', { exact: true });
  }

  get categoryButton(): Locator {
    return this.page.getByRole('button', { name: 'Category', exact: true });
  }

  categoryOption(name: string): Locator {
    return this.page.getByRole('option', { name: new RegExp(`^${name}`) });
  }

  async searchCategories(button: string, search: string) {
    await this.page.getByRole('button', { name: button, exact: true }).click();
    await this.page.getByLabel('Search categories').fill(search);
  }

  async chooseCategory(name: string, { button = 'Category', search = name.slice(0, 3).toLowerCase() } = {}) {
    await this.searchCategories(button, search);
    await this.categoryOption(name).click();
  }

  async paidIn() {
    await this.page.getByText('Paid in', { exact: true }).click();
  }

  async fill({ amount, payee, category, search }: Entry) {
    await this.amount.fill(amount);
    await this.payee.fill(payee);
    await this.chooseCategory(category, search ? { search } : {});
  }

  async closed() {
    await this.page.getByRole('dialog').waitFor({ state: 'detached' });
  }

  async submit() {
    await this.dialog('Add a transaction').getByRole('button', { name: 'Add transaction' }).click();
  }

  async split() {
    await this.page.getByRole('button', { name: 'Split between categories or payees' }).click();
  }

  partAmount(part: number): Locator {
    return this.page.getByLabel(`Amount for part ${String(part)}`);
  }

  partPayee(part: number): Locator {
    return this.page.getByLabel(`Paid to, for part ${String(part)}`);
  }

  get splitLeft(): Locator {
    return this.page.getByTestId('split-left');
  }

  async pairWithBank() {
    await this.page.getByRole('button', { name: 'Pair with the bank’s transaction' }).click();
  }
}
