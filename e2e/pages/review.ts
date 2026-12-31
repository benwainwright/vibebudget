import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class ReviewPage extends Component {
  public get card(): Locator {
    return this.page.getByTestId('month-review');
  }

  public get effect(): Locator {
    return this.page.getByTestId('review-effect');
  }

  public get fromLater(): Locator {
    return this.page.getByRole('switch', { name: 'Take what’s missing from later months' });
  }

  public suggestion(name: string): Locator {
    return this.page.getByTestId(`review-${name}`);
  }

  public newTarget(name: string): Locator {
    return this.page.getByLabel(`New target a month for ${name}`);
  }

  public async change(name: string) {
    await this.choice(name).check();
  }

  public async leave(name: string) {
    await this.choice(name).uncheck();
  }

  public async open() {
    await this.card.getByRole('link', { name: /^Review / }).click();
  }

  public async save() {
    await this.page.getByRole('button', { name: 'Save changes' }).click();
  }

  public async leaveAsTheyAre() {
    await this.page.getByRole('button', { name: 'Leave targets as they are' }).click();
  }

  private choice(name: string): Locator {
    return this.page.getByRole('checkbox', { name: `Change this target for ${name}` });
  }
}
