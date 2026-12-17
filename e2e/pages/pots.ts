import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** A Monzo pot's own page. */
export class PotPage extends Component {
  get balance(): Locator {
    return this.page.getByTestId('pot-balance');
  }

  get moves(): Locator {
    return this.page.getByRole('table', { name: 'Money moved in and out' });
  }
}
