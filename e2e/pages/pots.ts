import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class PotPage extends Component {
  public get balance(): Locator {
    return this.page.getByTestId('pot-balance');
  }

  public transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }
}

export class PotSettingsPage extends Component {
  public get pots(): Locator {
    return this.page.getByTestId('pots');
  }

  public get potPlan(): Locator {
    return this.pots.getByTestId('pot-plan');
  }

  public get potHistory(): Locator {
    return this.pots.getByTestId('pot-history');
  }

  public get moveMoneySwitch(): Locator {
    return this.pots.getByRole('switch', { name: /^Move money between pots/ });
  }

  public get autoBudgetSwitch(): Locator {
    return this.pots.getByRole('switch', { name: /^Auto budget by itself/ });
  }

  public async goto() {
    await this.page.goto('/settings/pots');
  }

  public async setPotMinimum(pot: string, pounds: string) {
    const field = this.pots.getByLabel(`Minimum in ${pot}`);
    await field.fill(pounds);
    await field.blur();
  }
}
