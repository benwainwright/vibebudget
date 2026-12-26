import type { Locator } from '@playwright/test';
import { Component } from './component.ts';

export class Offline extends Component {
  public get status(): Locator {
    return this.page.getByRole('status', { name: 'Connection' });
  }

  public get panel(): Locator {
    return this.page.getByRole('dialog', { name: /^(You’re offline|Changes made offline)$/ });
  }

  public change(name: string | RegExp): Locator {
    return this.panel.getByRole('listitem').filter({ hasText: name });
  }

  public async start() {
    await this.page.context().setOffline(true);
  }

  public async stop() {
    await this.page.context().setOffline(false);
  }

  public async open() {
    await this.status.getByRole('button').click();
  }

  public async settle(name: string | RegExp, answer: 'Use mine' | 'Keep the other') {
    await this.change(name).getByRole('button', { name: answer }).click();
  }
}
