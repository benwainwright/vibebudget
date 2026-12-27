import { type Locator } from '@playwright/test';
import { asPicked } from '#e2e/days.ts';
import { HomePage } from './home.ts';

export class ComingUpPage extends HomePage {
  public override get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Coming up' });
  }

  public override get upcoming(): Locator {
    return this.page.getByTestId('coming-up');
  }

  public async show(period: string) {
    await this.pick({ within: this.page, label: 'Dates shown', name: period });
  }

  public async between(from: string, to: string) {
    const [first, last] = [
      this.page.getByLabel('From', { exact: true }),
      this.page.getByLabel('To', { exact: true }),
    ];
    await first.fill(asPicked(from));
    await first.press('Enter');
    await last.fill(asPicked(to));
    await last.press('Enter');
  }
}
