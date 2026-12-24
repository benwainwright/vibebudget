import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Exporting everything to a file, and importing one. */
export class DataPage extends Component {
  async goto() {
    await this.page.goto('/settings/data');
  }

  /** The access tokens, on a page of their own. */
  async gotoTokens() {
    await this.page.goto('/settings/access');
  }

  async export() {
    const downloading = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: 'Export everything' }).click();
    return downloading;
  }

  /** Imports a file, which asks first before replacing everything. */
  async import(file: string): Promise<Locator> {
    await this.page.getByLabel('Export file').setInputFiles(file);
    await this.page.getByRole('button', { name: 'Import' }).click();
    return this.dialog('Replace everything here?');
  }

  /** Makes an access token, and returns it as shown, the one time it is. */
  async makeToken(name: string, canChange = false): Promise<string> {
    await this.page.getByLabel('Token name').fill(name);
    if (canChange) await this.page.getByRole('checkbox', { name: 'Can change data' }).check();
    await this.page.getByRole('button', { name: 'Make a token' }).click();
    return (await this.page.getByTestId('new-token').innerText()).trim();
  }

  token(name: string): Locator {
    return this.page.getByRole('list', { name: 'Access tokens' }).getByRole('listitem', { name });
  }

  async revokeToken(name: string) {
    await this.token(name).getByRole('button', { name: 'Revoke' }).click();
    await this.page.getByRole('tooltip').getByRole('button', { name: 'Revoke' }).click();
  }
}
