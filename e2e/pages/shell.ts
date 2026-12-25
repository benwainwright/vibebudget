import { expect, type Locator } from '@playwright/test';
import { E2E_PASSWORD } from '../../playwright.config.ts';
import { Component } from './component.ts';

export class SignInPage extends Component {
  public get name(): Locator {
    return this.page.getByRole('textbox', { name: 'Name' });
  }

  public get password(): Locator {
    return this.page.getByRole('textbox', { name: 'Password' });
  }

  public get signInButton(): Locator {
    return this.page.getByRole('button', { name: 'Sign in' });
  }

  public get wrongPassword(): Locator {
    return this.page.getByText('Wrong name or password');
  }

  public async signIn(password = E2E_PASSWORD, name = 'admin') {
    await this.name.fill(name);
    await this.password.fill(password);
    await this.signInButton.click();
  }
}

export class Shell extends Component {
  public get sidebar(): Locator {
    return this.page.getByRole('complementary');
  }

  public get mainMenu(): Locator {
    return this.page.getByRole('navigation', { name: 'Main' });
  }

  public async goToSetting(name: string) {
    await this.go('Settings');
    await this.page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name: new RegExp(`^${escape(name)}`) })
      .click();
    await expect(this.page).toHaveURL(/\/settings\/./);
  }

  public async go(name: string) {
    await this.mainMenu.getByRole('link', { name, exact: true }).click();
  }

  public account(name: string): Locator {
    return this.sidebar.getByRole('link', { name: new RegExp(`^${escape(name)}`) });
  }

  public get pots(): Locator {
    return this.page.getByTestId('pots-nav');
  }

  public pot(name: string): Locator {
    return this.pots.getByRole('link', { name: new RegExp(`^${escape(name)}`) });
  }

  public async togglePot(name: string) {
    await this.page.getByRole('button', { name: 'Choose which pots show' }).click();
    await this.page.getByRole('menuitem', { name }).click();
    await this.page.keyboard.press('Escape');
  }

  public async signOut() {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }

  public get tabs(): Locator {
    return this.page.getByRole('navigation', { name: 'Tabs' });
  }

  public async tab(name: string, { more = false } = {}) {
    if (!more) return this.tabs.getByRole('link', { name }).click();
    await this.tabs.getByRole('button', { name: 'More' }).click();
    await this.page.getByRole('link', { name }).click();
  }

  public heading(name: string): Locator {
    return this.page.getByRole('heading', { name });
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
