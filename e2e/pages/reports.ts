import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class ReportsPage extends Component {
  get spending(): Locator {
    return this.page.getByRole('table', { name: 'Spending by category and month' });
  }

  spendingOn(category: string): Locator {
    return this.spending.getByTestId(`row-${category}`);
  }

  async openAmount(name: string) {
    await this.spending.getByRole('button', { name }).click();
  }

  get activity(): Locator {
    return this.page.getByRole('dialog').getByTestId('activity');
  }

  get columns(): Locator {
    return this.spending.locator('thead th');
  }

  async showDates(choice: string) {
    await this.page.getByLabel('Dates shown').click();
    await this.option(choice).click();
  }

  async earlier() {
    await this.page.getByRole('button', { name: 'Earlier' }).click();
  }

  async tab(name: string) {
    await this.page.getByRole('tab', { name }).click();
  }

  get byPayee(): Locator {
    return this.page.getByRole('table', { name: 'Spending by payee and month' });
  }

  spendingWith(payee: string): Locator {
    return this.byPayee.getByTestId(`payee-${payee}`);
  }

  async addUpBy(choice: 'Payee' | 'Payee tag') {
    await this.page.getByRole('radiogroup', { name: 'Add up by' }).getByText(choice, { exact: true }).click();
  }

  spendingTagged(tag: string): Locator {
    return this.page.getByRole('table', { name: 'Spending by tag and month' }).getByTestId(`tag-${tag}`);
  }

  get balance(): Locator {
    return this.page.getByTestId('budget-balance');
  }

  chart(title: string): Locator {
    return this.page.getByRole('group', { name: title });
  }

  get forecastTable(): Locator {
    return this.page.getByRole('table', { name: 'Forecast by month' });
  }

  dates(choice: string): Locator {
    return this.page.getByRole('main').locator('.ant-select').getByText(choice, { exact: true });
  }
}
