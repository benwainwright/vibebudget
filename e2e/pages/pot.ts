import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class PotPage extends Component {
  public get balance(): Locator {
    return this.page.getByTestId('shown-balance');
  }

  public transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }
}
