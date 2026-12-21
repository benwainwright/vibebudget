import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Reports: spending by category or payee and month, and the forecast. */
export class ReportsPage extends Component {
  get spending(): Locator {
    return this.page.getByRole('table', { name: 'Spending by category and month' });
  }

  spendingOn(category: string): Locator {
    return this.spending.getByTestId(`row-${category}`);
  }

  /** Opens what an amount is made of, named by its category or group, then its month or "total". */
  async openAmount(name: string) {
    await this.spending.getByRole('button', { name }).click();
  }

  /** The transactions that make up the amount opened. */
  get activity(): Locator {
    return this.page.getByRole('dialog').getByTestId('activity');
  }

  get columns(): Locator {
    return this.spending.locator('thead th');
  }

  /** Picks the dates a report covers, from those it offers. */
  async showDates(choice: string) {
    await this.page.getByLabel('Dates shown').click();
    await this.option(choice).click();
  }

  /** The same length of time, just before. */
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

  /** Adds the payee report up by payee or by payee tag. */
  async addUpBy(choice: 'Payee' | 'Payee tag') {
    await this.page.getByRole('radiogroup', { name: 'Add up by' }).getByText(choice, { exact: true }).click();
  }

  spendingTagged(tag: string): Locator {
    return this.page.getByRole('table', { name: 'Spending by tag and month' }).getByTestId(`tag-${tag}`);
  }

  /** The bars for how much buffer each month builds. */
  get buffer(): Locator {
    return this.page.getByRole('img', { name: 'Buffer built each month' });
  }

  bufferIn(month: string): Locator {
    return this.buffer.getByTestId(`buffer-${month}`);
  }

  get forecastTable(): Locator {
    return this.page.getByRole('table', { name: 'Forecast by month' });
  }

  async targetsSpend(choice: string) {
    await this.page.getByRole('radiogroup', { name: 'Targets spend' }).getByText(choice).click();
  }

  async forecastAhead(choice: string) {
    await this.page.getByRole('radiogroup', { name: 'How far ahead' }).getByText(choice).click();
  }

  ahead(choice: string): Locator {
    return this.page.getByRole('radio', { name: choice });
  }
}
