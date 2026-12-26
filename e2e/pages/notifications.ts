import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class NotificationsPage extends Component {
  public get deviceSwitch(): Locator {
    return this.page.getByRole('switch', { name: /^Notify me on this device/ });
  }

  public async goto() {
    await this.page.goto('/settings/notifications');
  }
}
