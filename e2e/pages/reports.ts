import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class ReportsPage extends Component {
  public get spending(): Locator {
    return this.page.getByRole('table', { name: 'Spending by category and month' });
  }

  public get activity(): Locator {
    return this.page.getByRole('dialog').getByTestId('activity');
  }

  public get columns(): Locator {
    return this.spending.locator('thead th');
  }

  public get byPayee(): Locator {
    return this.page.getByRole('table', { name: 'Spending by payee and month' });
  }

  public get balance(): Locator {
    return this.page.getByTestId('budget-balance');
  }

  public get forecastTable(): Locator {
    return this.page.getByRole('table', { name: 'Forecast by month' });
  }

  public balancesOf(name: string): Locator {
    return this.page.getByRole('table', { name: 'Balances by account and month' }).getByTestId(`balance-${name}`);
  }

  public changeIn(name: string): Locator {
    return this.page.getByRole('table', { name: 'Changes in spending by category' }).getByTestId(`change-${name}`);
  }

  public costOf(name: string): Locator {
    return this.page.getByRole('table', { name: 'Regular payments by cost' }).getByTestId(`regular-${name}`);
  }

  public spendingOn(category: string): Locator {
    return this.spending.getByTestId(`row-${category}`);
  }

  public async openAmount(name: string) {
    await this.spending.getByRole('button', { name }).click();
  }

  public async showDates(choice: string) {
    await this.page.getByLabel('Dates shown').click();
    await this.option(choice).click();
  }

  public async earlier() {
    await this.page.getByRole('button', { name: 'Previous' }).click();
  }

  public async tab(name: string) {
    await this.page.getByRole('tab', { name }).click();
  }

  public spendingWith(payee: string): Locator {
    return this.byPayee.getByTestId(`payee-${payee}`);
  }

  public async addUpBy(choice: 'Payee' | 'Payee tag') {
    await this.page.getByRole('radiogroup', { name: 'Add up by' }).getByText(choice, { exact: true }).click();
  }

  public spendingTagged(tag: string): Locator {
    return this.page.getByRole('table', { name: 'Spending by tag and month' }).getByTestId(`tag-${tag}`);
  }

  public chart(title: string): Locator {
    return this.page.getByRole('group', { name: title });
  }

  public dates(choice: string): Locator {
    return this.page.getByRole('main').locator('.ant-select').getByText(choice, { exact: true });
  }
}
