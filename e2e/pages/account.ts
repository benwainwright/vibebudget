import { expect } from '@playwright/test';
import { Component } from './component.ts';

export class AccountPage extends Component {
  public async changePassword(current: string, next: string) {
    await this.page.getByLabel('Current password').fill(current);
    await this.page.getByLabel('New password').fill(next);
    await this.save('New password');
    await expect(this.page.getByText('Password changed')).toBeVisible();
  }

  public async changeName(name: string) {
    await this.page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await this.save('Name');
    await expect(this.notice(`You sign in as ${name} now`)).toBeVisible();
  }

  public async setUpMonzo(clientId: string, clientSecret: string) {
    await this.page.getByLabel('Client ID').fill(clientId);
    await this.page.getByLabel('Client secret').fill(clientSecret);
    await this.save('Client secret');
    await expect(this.notice('Monzo is ready to link')).toBeVisible();
  }

  private async save(label: string) {
    const field = this.page
      .getByRole('textbox', { name: label, exact: true })
      .or(this.page.getByLabel(label, { exact: true }));
    await this.page
      .locator('form')
      .filter({ has: field })
      .getByRole('button', { name: 'Save', exact: true })
      .click();
  }
}
