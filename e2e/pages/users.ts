import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** The Users page in Settings, for the admin. */
export class UsersPage extends Component {
  user(name: string): Locator {
    return this.page.getByRole('list', { name: 'Users' }).getByRole('listitem', { name });
  }

  async add(name: string, password: string) {
    await this.page.getByRole('button', { name: 'Add user' }).click();
    const panel = this.page.getByRole('dialog');
    await panel.getByLabel('Name').fill(name);
    await panel.getByLabel('Password').fill(password);
    await panel.getByRole('button', { name: 'Add user' }).click();
    await expect(this.user(name)).toBeVisible();
  }

  async remove(name: string) {
    await this.user(name).getByRole('button', { name: 'Remove' }).click();
    await this.page.getByRole('button', { name: 'Remove for good' }).click();
    await expect(this.user(name)).toBeHidden();
  }
}

/** Your account in Settings: your name, password and Monzo client. */
export class AccountPage extends Component {
  async changePassword(current: string, next: string) {
    await this.page.getByLabel('Current password').fill(current);
    await this.page.getByLabel('New password').fill(next);
    await this.page.getByRole('button', { name: 'Change password' }).click();
    await expect(this.page.getByText('Password changed')).toBeVisible();
  }
}
