import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class UsersPage extends Component {
  public user(name: string): Locator {
    return this.page.getByRole('list', { name: 'Users' }).getByRole('listitem', { name });
  }

  public async add(name: string, password: string) {
    await this.page.getByRole('button', { name: 'Add user' }).click();
    const panel = this.page.getByRole('dialog');
    await panel.getByLabel('Name').fill(name);
    await panel.getByLabel('Password').fill(password);
    await panel.getByRole('button', { name: 'Add' }).click();
    await expect(this.user(name)).toBeVisible();
  }

  public async resetPassword(name: string, password: string) {
    await this.user(name).getByRole('button', { name: 'Reset password' }).click();
    const panel = this.dialog(`Reset password for ${name}`);
    await panel.getByLabel('New password').fill(password);
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(this.notice(`${name} has a new password`)).toBeVisible();
    await expect(panel).toBeHidden();
  }

  public async remove(name: string) {
    await this.user(name).getByRole('button', { name: 'Delete' }).click();
    await this.dialog(`Delete ${name}?`).getByRole('button', { name: 'Delete' }).click();
    await expect(this.user(name)).toBeHidden();
  }
}
