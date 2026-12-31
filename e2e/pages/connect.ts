import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class ConnectPage extends Component {
  public get asking(): Locator {
    return this.page.getByText('wants to use your budget');
  }

  public async onlyLook() {
    await this.page.getByRole('radio', { name: 'Only look at my budget' }).check();
  }

  public async refuse() {
    await this.page.getByRole('button', { name: 'Don’t allow' }).click();
  }

  public async allow() {
    await this.page.getByRole('button', { name: 'Allow', exact: true }).click();
  }
}
