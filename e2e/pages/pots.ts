import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** A Monzo pot's own page: its account's ledger. */
export class PotPage extends Component {
  get balance(): Locator {
    return this.page.getByTestId('pot-balance');
  }

  /** A transaction in the pot's ledger, such as money moved in from its account. */
  transaction(payee: string): Locator {
    return this.page.getByTestId(`transaction-${payee}`);
  }
}
