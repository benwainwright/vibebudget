import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Payees: searching them, and merging some into one. */
export class PayeesPage extends Component {
  payee(name: string): Locator {
    return this.page.getByTestId(`payee-${name}`);
  }

  async search(text: string) {
    await this.page.getByLabel('Search payees').fill(text);
  }

  /** Merges payees into one, with a name to keep. */
  async merge(names: string[], keep: string) {
    for (const name of names) await this.page.getByLabel(`Choose ${name}`).click();
    await this.page.getByRole('button', { name: `Merge ${names.length} payees` }).click();
    await this.page.getByRole('combobox', { name: 'Name to keep' }).fill(keep);
    await this.page.getByRole('button', { name: 'Merge', exact: true }).click();
  }
}
