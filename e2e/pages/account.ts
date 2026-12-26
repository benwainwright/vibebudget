import { expect } from '@playwright/test';
import { Component } from './component.ts';

export class AccountPage extends Component {
  public async changePassword(current: string, next: string) {
    await this.page.getByLabel('Current password').fill(current);
    await this.page.getByLabel('New password').fill(next);
    await this.page.getByRole('button', { name: 'Change password' }).click();
    await expect(this.page.getByText('Password changed')).toBeVisible();
  }

  public async changeName(name: string) {
    await this.page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await this.page.getByRole('button', { name: 'Save name' }).click();
    await expect(this.notice(`You sign in as ${name} now`)).toBeVisible();
  }

  public async setUpMonzo(clientId: string, clientSecret: string) {
    await this.page.getByLabel('Client ID').fill(clientId);
    await this.page.getByLabel('Client secret').fill(clientSecret);
    await this.page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(this.notice('Monzo is ready to link')).toBeVisible();
  }
}
