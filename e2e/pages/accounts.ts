import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

type NewAccount = { name: string; balance?: string; type?: string; onBudget?: boolean };

/** Accounts: adding, editing and deleting them, and linking, syncing and unlinking banks. */
export class AccountsPage extends Component {
  async goto() {
    await this.page.goto('/accounts');
  }

  account(name: string | RegExp): Locator {
    return this.page.getByTestId(typeof name === 'string' ? `account-${name}` : new RegExp(`^account-.*${name.source}`));
  }

  balanceCheck(name: string): Locator {
    return this.account(name).getByTestId('balance-check');
  }

  /** Picks an item from an account's menu. */
  async menu(name: string, item: string | RegExp) {
    await this.account(name)
      .getByRole('button', { name: `More for ${name}` })
      .click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  async add({ name, balance, type, onBudget = true }: NewAccount) {
    await this.page.getByRole('button', { name: 'Add account' }).click();
    const dialog = this.dialog('Add account');
    await dialog.getByLabel('Account name').fill(name);
    if (type) await this.pick(dialog, 'Type', type);
    if (balance) await dialog.getByLabel('Current balance').fill(balance);
    if (!onBudget) await dialog.getByLabel('Include in budget').click();
    await dialog.getByRole('button', { name: 'Add account' }).click();
    await expect(dialog).toBeHidden();
  }

  /** Adds an account for cash on hand, which the dialog names Cash. */
  async addCash(): Promise<Locator> {
    await this.page.getByRole('button', { name: 'Add cash' }).click();
    const dialog = this.dialog('Add cash on hand');
    await dialog.getByRole('button', { name: 'Add account' }).click();
    return dialog;
  }

  /** Opens an account's edit dialog, changes it, and saves it. */
  async edit(name: string, change: { name?: string; closed?: boolean }) {
    await this.menu(name, 'Edit account');
    const dialog = this.dialog(`Edit ${name}`);
    if (change.name) await dialog.getByLabel('Account name').fill(change.name);
    if (change.closed) await dialog.getByLabel('Closed').click();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
  }

  async unlink(name: string, bank: string) {
    await this.menu(name, `Unlink from ${bank}`);
    await this.dialog(`Unlink ${name}?`).getByRole('button', { name: 'Unlink' }).click();
  }

  async delete(name: string) {
    await this.menu(name, 'Delete account');
    await this.dialog(`Delete ${name}?`).getByRole('button', { name: 'Delete' }).click();
  }

  async matchBank(name: string) {
    await this.balanceCheck(name).getByRole('button', { name: 'Match bank' }).click();
  }

  /** Syncs one account, or the only one there is. */
  async sync(name?: string) {
    await (name ? this.account(name) : this.page).getByRole('button', { name: 'Sync' }).click();
  }

  async reconnect(name: string) {
    await this.account(name).getByRole('button', { name: 'Reconnect' }).click();
  }

  /** Opens the dialog for linking a bank, which says which provider it will go through. */
  async openLinkBank() {
    await this.page.getByRole('button', { name: 'Link bank account' }).click();
  }

  /**
   * Links a bank, through a provider chosen in the dialog or the default
   * one. The mock bank approves it straight away and sends the browser back
   * to the app.
   */
  async linkBank(bank: string, provider?: string) {
    await this.openLinkBank();
    if (provider) await this.page.getByText(provider, { exact: true }).click();
    await this.chooseBank(bank);
  }

  async chooseBank(bank: string) {
    await this.page.getByRole('button', { name: bank }).click();
  }

  /** The text that says which provider a bank will be linked through. */
  through(provider: string): Locator {
    return this.page.getByText(`through ${provider}`);
  }

  /** Refuses access at Monzo rather than allowing it, the next time it asks. */
  async refuseAtMonzo() {
    await this.page.route(
      (url) => url.pathname === '/monzo/auth',
      (route) => route.continue({ url: `${route.request().url()}&deny=1` }),
      { times: 1 },
    );
  }

  /** On the page the bank sends the browser back to, says it's done and goes back to the accounts. */
  async finishLinking() {
    await expect(this.page.getByText('Linked 1 account')).toBeVisible();
    await this.page.getByRole('link', { name: 'Go to accounts' }).click();
  }

  /** Monzo first asks for access to be allowed in its app. */
  async continueInMonzo() {
    await expect(this.page.getByText('Open the Monzo app and allow access to your account')).toBeVisible();
    await this.page.getByRole('button', { name: 'Continue' }).click();
  }
}
