import { expect } from '@playwright/test';
import { Component } from './component.ts';

export class AccountPage extends Component {
  public async changePassword(current: string, next: string) {
    await this.page.getByLabel('Current password').fill(current);
    await this.page.getByLabel('New password').fill(next);
    await this.page.getByRole('button', { name: 'Change password' }).click();
    await expect(this.page.getByText('Password changed')).toBeVisible();
  }
}
