import { hasText } from '@budget/core';
import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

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
    return this.page.getByRole('option', { name });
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
    await this.chooseCategory(category, hasText(search) ? { search } : {});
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
