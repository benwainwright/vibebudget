import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class AutoBudgetPage extends Component {
  async goto() {
    await this.page.goto('/history?show=auto');
  }

  get ranNotice(): Locator {
    return this.page.getByRole('alert').filter({ hasText: /^Auto budget/ });
  }

  async seeWhatItDid() {
    await this.ranNotice.getByRole('button', { name: 'See what it did' }).click();
  }

  async dismissNotice() {
    await this.ranNotice.getByRole('button', { name: 'Dismiss' }).click();
  }

  step(title: string | RegExp): Locator {
    return this.page.getByRole('region', { name: title });
  }

  get runs(): Locator {
    return this.page.locator('button.history-row');
  }
}
