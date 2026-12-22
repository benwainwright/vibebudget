import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** What auto budget did: the page that says so, and the notice above every page after it runs by itself. */
export class AutoBudgetPage extends Component {
  async goto() {
    await this.page.goto('/auto-budget');
  }

  /** The notice that it ran since you last looked. */
  get ranNotice(): Locator {
    return this.page.getByRole('alert').filter({ hasText: /^Auto budget/ });
  }

  /** Follows the notice to what the run did. */
  async seeWhatItDid() {
    await this.ranNotice.getByRole('button', { name: 'See what it did' }).click();
  }

  async dismissNotice() {
    await this.ranNotice.getByRole('button', { name: 'Dismiss' }).click();
  }

  /** One kind of thing the open run did, such as covering overspending, with a row for each category. */
  step(title: string | RegExp): Locator {
    return this.page.getByRole('region', { name: title });
  }

  /** Each run listed, newest first, by its headline and what set it off. */
  get runs(): Locator {
    return this.page.locator('.ant-collapse-header');
  }
}
