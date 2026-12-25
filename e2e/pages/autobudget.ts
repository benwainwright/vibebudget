import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class AutoBudgetPage extends Component {
  public async goto() {
    await this.page.goto('/history?show=auto');
  }

  public get ranNotice(): Locator {
    return this.page.getByRole('alert').filter({ hasText: /^Auto budget/ });
  }

  public async seeWhatItDid() {
    await this.ranNotice.getByRole('button', { name: 'See what it did' }).click();
  }

  public async dismissNotice() {
    await this.ranNotice.getByRole('button', { name: 'Dismiss' }).click();
  }

  public step(title: string | RegExp): Locator {
    return this.page.getByRole('region', { name: title });
  }

  public get runs(): Locator {
    return this.page.locator('button.history-row');
  }
}
