import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class DataPage extends Component {
  public async goto() {
    await this.page.goto('/settings/data');
  }

  public async gotoTokens() {
    await this.page.goto('/settings/access');
  }

  public async export() {
    const downloading = this.page.waitForEvent('download');
    await this.page.getByRole('button', { name: 'Export everything' }).click();
    return downloading;
  }

  public async import(file: string): Promise<Locator> {
    await this.page.getByLabel('Export file').setInputFiles(file);
    await this.page.getByRole('button', { name: 'Import' }).click();
    return this.dialog('Replace everything here?');
  }

  public async makeToken(name: string, canChange = false): Promise<string> {
    await this.page.getByRole('button', { name: 'Add token' }).click();
    const panel = this.dialog('Add token');
    await panel.getByLabel('Name').fill(name);
    if (canChange) {
      await panel.getByRole('switch', { name: 'Can change data' }).click();
    }
    await panel.getByRole('button', { name: 'Add' }).click();
    const shown = await this.page.getByTestId('new-token').textContent();
    return (shown ?? '').trim();
  }

  public token(name: string): Locator {
    return this.page.getByRole('list', { name: 'Access tokens' }).getByRole('listitem', { name });
  }

  public async revokeToken(name: string) {
    await this.token(name).getByRole('button', { name: 'Revoke' }).click();
    await this.page.getByRole('tooltip').getByRole('button', { name: 'Revoke' }).click();
  }
}
