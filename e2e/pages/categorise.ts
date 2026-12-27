import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class CategorisePage extends Component {
  public get item(): Locator {
    return this.page.getByTestId('categorise-item');
  }

  public get search(): Locator {
    return this.page.getByLabel('Search categories');
  }

  public panel(payee: string | RegExp): Locator {
    return this.page.getByRole('dialog', {
      name: typeof payee === 'string' ? `Categorise ${payee}` : payee,
    });
  }

  public choice(name: string): Locator {
    return this.page.getByRole('button', { name: `Put it in ${name}` });
  }

  public async skipPast(payee: string) {
    if (await this.panel(payee).isVisible()) {
      await this.skip();
    }
  }

  public async skip() {
    await this.page.getByRole('button', { name: 'Skip this one' }).click();
  }
}
