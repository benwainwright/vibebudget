import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Reports: spending by category and month, and the forecast. */
export class ReportsPage extends Component {
  get spending(): Locator {
    return this.page.getByRole('table', { name: 'Spending by category and month' });
  }

  spendingOn(category: string): Locator {
    return this.spending.getByTestId(`row-${category}`);
  }

  get columns(): Locator {
    return this.spending.locator('thead th');
  }

  async showMonths(choice: string) {
    await this.page.getByRole('radiogroup', { name: 'Months shown' }).getByText(choice).click();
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
