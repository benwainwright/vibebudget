import { hasText } from '@budget/core';
import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

type NewAccount = { name: string; balance?: string; type?: string; onBudget?: boolean };

export class AccountsPage extends Component {
  public async goto() {
    await this.page.goto('/settings/accounts');
  }

  public account(name: string): Locator {
    return this.page.getByTestId(`account-${name}`);
  }

  public accountsNamedLike(part: string): Locator {
    return this.page.locator(`[data-testid^="account-"][data-testid*="${part}"]`);
  }

  public balanceCheck(name: string): Locator {
    return this.account(name).getByTestId('balance-check');
  }

  public liveUpdates(accountId: string): Locator {
    return this.page.getByTestId(`webhook-${accountId}`);
  }

  public async menu(name: string, item: string | RegExp) {
    await this.account(name)
      .getByRole('button', { name: `More for ${name}` })
      .click();
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  public async add({ name, balance, type, onBudget = true }: NewAccount) {
    await this.page.getByRole('button', { name: 'Add account' }).click();
    const dialog = this.dialog('Add account');
    await dialog.getByLabel('Account name').fill(name);
    if (hasText(type)) {
      await this.pick({ within: dialog, label: 'Type', name: type });
    }
    if (hasText(balance)) {
      await dialog.getByLabel('Current balance').fill(balance);
    }
    if (!onBudget) {
      await dialog.getByLabel('Include in budget').click();
    }
    await dialog.getByRole('button', { name: 'Add account' }).click();
    await expect(dialog).toBeHidden();
  }

  public async addCash(): Promise<Locator> {
    await this.page.getByRole('button', { name: 'Add cash' }).click();
    const dialog = this.dialog('Add cash on hand');
    await dialog.getByRole('button', { name: 'Add account' }).click();
    return dialog;
  }

  public async edit(name: string, change: { name?: string; closed?: boolean }) {
    await this.menu(name, 'Edit account');
    const dialog = this.dialog(`Edit ${name}`);
    if (hasText(change.name)) {
      await dialog.getByLabel('Account name').fill(change.name);
    }
    if (change.closed === true) {
      await dialog.getByLabel('Closed').click();
    }
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
  }

  public async unlink(name: string) {
    await this.menu(name, 'Unlink from Monzo');
    await this.dialog(`Unlink ${name}?`).getByRole('button', { name: 'Unlink' }).click();
  }

  public async delete(name: string) {
    await this.menu(name, 'Delete account');
    await this.dialog(`Delete ${name}?`).getByRole('button', { name: 'Delete' }).click();
  }

  public async matchBank(name: string) {
    await this.balanceCheck(name).getByRole('button', { name: 'Match bank' }).click();
  }

  public async sync(name?: string) {
    await (hasText(name) ? this.account(name) : this.page).getByRole('button', { name: 'Sync' }).click();
  }

  public async reconnect(name: string) {
    await this.account(name).getByRole('button', { name: 'Reconnect' }).click();
  }

  public async linkMonzo() {
    await this.page.getByRole('button', { name: 'Link Monzo' }).click();
    await this.page.getByRole('button', { name: 'Continue to Monzo' }).click();
  }

  public async refuseAtMonzo() {
    await this.page.route(
      (url) => url.pathname === '/monzo/auth',
      (route) => route.continue({ url: `${route.request().url()}&deny=1` }),
      { times: 1 },
    );
  }

  public async finishLinking() {
    await expect(this.page.getByText('Linked 1 account')).toBeVisible();
    await this.page.getByRole('link', { name: 'Go to accounts' }).click();
  }

  public async continueInMonzo() {
    await expect(this.page.getByText('Open the Monzo app and allow access to your account')).toBeVisible();
    await this.page.getByRole('button', { name: 'Continue' }).click();
  }
}
