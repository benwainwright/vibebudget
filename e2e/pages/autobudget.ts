import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class AutoBudgetPage extends Component {
  public get byItselfSwitch(): Locator {
    return this.page.getByRole('switch', { name: /^Auto budget by itself/ });
  }

  public get ranNotice(): Locator {
    return this.page.getByRole('status').filter({ hasText: /^Auto budget/ });
  }

  public get runs(): Locator {
    return this.page.getByRole('listitem').locator('button[aria-expanded]');
  }

  public async goto() {
    await this.page.goto('/history?show=auto');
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
}
