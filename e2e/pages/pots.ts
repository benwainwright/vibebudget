import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class PotPage extends Component {
  get balance(): Locator {
    return this.page.getByTestId('pot-balance');
  }

  transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }
}

export class PotSettingsPage extends Component {
  async goto() {
    await this.page.goto('/settings/pots');
  }

  get pots(): Locator {
    return this.page.getByTestId('pots');
  }

  get potPlan(): Locator {
    return this.pots.getByTestId('pot-plan');
  }

  get potHistory(): Locator {
    return this.pots.getByTestId('pot-history');
  }

  get moveMoneySwitch(): Locator {
    return this.pots.getByRole('switch', { name: /^Move money between pots/ });
  }

  get autoBudgetSwitch(): Locator {
    return this.pots.getByRole('switch', { name: /^Auto budget by itself/ });
  }

  async setPotMinimum(pot: string, pounds: string) {
    const field = this.pots.getByLabel(`Minimum in ${pot}`);
    await field.fill(pounds);
    await field.blur();
  }
}
