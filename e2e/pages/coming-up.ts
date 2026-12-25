import { type Locator } from '@playwright/test';
import { HomePage } from './home.ts';

export class ComingUpPage extends HomePage {
  public override get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Coming up' });
  }

  public override get upcoming(): Locator {
    return this.page.getByTestId('coming-up');
  }

  public async show(period: string) {
    await this.pick({ within: this.page, label: 'Show', name: period });
  }

  public async between(from: string, to: string) {
    await this.page.getByLabel('To', { exact: true }).fill(to);
    await this.page.getByLabel('From', { exact: true }).fill(from);
  }
}
