import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** The transactions list: one account's, every account's, or those in a category, with tag or schedule. */
export class TransactionsPage extends Component {
  async goto(accountId?: string) {
    await this.page.goto(accountId ? `/transactions?accountId=${accountId}` : '/transactions');
  }

  /** The search box, for the query language. */
  get search(): Locator {
    return this.page.getByRole('combobox', { name: 'Search transactions' });
  }

  /** What the search box suggests at the cursor. */
  get suggestions(): Locator {
    return this.page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option');
  }

  /** Types into the search box, a key at a time as you would. */
  async typeSearch(text: string) {
    await this.search.pressSequentially(text);
  }

  /** Picks a suggestion from the list. */
  async pickSuggestion(label: string) {
    await this.suggestions.filter({ has: this.page.getByText(label, { exact: true }) }).click();
  }

  transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }

  /** Every transaction shown. */
  get transactions(): Locator {
    return this.page.getByTestId(/^transaction-/);
  }

  /** The payees of the transactions shown, in order. */
  payees() {
    return this.names(this.page, 'transaction-');
  }

  /** The entries that stand for several transfers made on one day. */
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

  /** Presses a transaction, away from its controls, to tick it. */
  async pressRow(payee: string) {
    await this.transaction(payee).locator('.c-amt').click();
  }

  ticked(payee: string): Locator {
    return this.transaction(payee).getByRole('checkbox', { name: `Choose ${payee}` });
  }

  /** Presses a transaction's payee, to show only theirs. */
  async showPayee(payee: string) {
    await this.transaction(payee)
      .getByRole('button', { name: `Show only ${payee}` })
      .click();
  }

  /** Goes to a transaction's payee on the Payees page. */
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

  /** A card payment the bank hasn't settled yet. */
  pending(payee: string): Locator {
    return this.page.getByTestId(`pending-${payee}`);
  }

  /** Settles a pending payment now, rather than waiting for the bank. */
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

  /** The running balance on each row. */
  get balances(): Locator {
    return this.page.getByTestId('balance');
  }

  get empty(): Locator {
    return this.page.getByText('No transactions.');
  }

  /** Opens the panel for adding a transaction, starting in the account shown. */
  async add() {
    await this.page.getByRole('button', { name: 'Add transaction' }).click();
  }

  /** Picks an item from a transaction's menu. */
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

  /** Ticks a transaction, to change it along with others. */
  async choose(payee: string) {
    await this.transaction(payee).getByLabel(`Choose ${payee}`).check();
  }

  /** What to do with the transactions ticked. */
  get chosen(): Locator {
    return this.page.getByRole('toolbar', { name: 'Chosen transactions' });
  }

  /** Changes every transaction ticked at once. */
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
    // Closes the tags' suggestions, which would cover the button.
    if (change.tags) await form.getByText('Only what you fill in changes').click();
    await form.getByRole('button', { name: /^Change \d+ transactions?$/ }).click();
    await expect(form).toBeHidden();
  }

  async deleteChosen() {
    await this.chosen.getByRole('button', { name: 'Delete' }).click();
    await this.page.getByRole('tooltip').getByRole('button', { name: 'Delete', exact: true }).click();
  }

  /** Edits a transaction's payee, amount, note and tags. */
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

  /** Splits a transaction into parts, each an amount and a category; the first part keeps its category. */
  async split(payee: string, parts: { amount: string; category?: string }[]) {
    await this.menu(payee, 'Split across categories');
    const form = this.page.getByRole('form', { name: 'Split' });
    for (const [index, part] of parts.entries()) {
      if (part.category) await this.pick(form.getByTestId(`split-${String(index)}`), `Category ${String(index + 1)}`, part.category);
      await form.getByLabel(`Amount ${String(index + 1)}`).fill(part.amount);
    }
    await expect(form.getByTestId('split-left')).toContainText('All allocated');
    await form.getByRole('button', { name: 'Save split' }).click();
    await expect(form).toBeHidden();
  }

  /** Puts a split transaction back in one piece. */
  async undoSplit(payee: string) {
    await this.menu(payee, 'Split across categories');
    const form = this.page.getByRole('form', { name: 'Split' });
    await form.getByRole('button', { name: 'Undo split' }).click();
    await expect(form).toBeHidden();
  }

  /** Opens the explanation of where a transaction's category came from. */
  async whyCategory(payee: string): Promise<Locator> {
    await this.menu(payee, 'Why this category?');
    // The menu takes an Escape until it has faded away.
    await this.settled();
    return this.page.getByRole('dialog');
  }

  /** Schedules a transaction, starting from what it is. */
  async schedule(payee: string, name: string): Promise<Locator> {
    await this.menu(payee, 'Schedule this');
    const form = this.page.getByRole('form', { name: 'Scheduled transaction' });
    await form.getByLabel('Name').fill(name);
    return form;
  }

  /** Opens the dialog that makes a rule from a transaction. */
  async ruleFrom(payee: string) {
    await this.menu(payee, 'Create a rule from this');
    const dialog = this.dialog('Create a rule');
    return { dialog, statement: dialog.getByRole('combobox', { name: 'Rule' }) };
  }

  /** Empties the search box and searches, to show everything again. */
  async clearSearch() {
    await this.search.fill('');
    await this.search.press('Enter');
  }

  async sortBy(column: string) {
    await this.page.getByRole('button', { name: `Sort by ${column}` }).click();
  }
}

type Entry = { amount: string; payee: string; category: string; search?: string };

/** The page for adding a transaction by hand, on a phone or not, and pairing one with the bank's. */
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

  /** A category in the list a category button opens, with what it has left. */
  categoryOption(name: string): Locator {
    return this.page.getByRole('option', { name: new RegExp(`^${name}`) });
  }

  async searchCategories(button: string, search: string) {
    await this.page.getByRole('button', { name: button, exact: true }).click();
    await this.page.getByLabel('Search categories').fill(search);
  }

  /** Chooses a category from the list a button opens, found by searching. */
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

  /** Waits for it to slide away, which changes the address. */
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
