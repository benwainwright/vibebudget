import { expect, type Locator } from '@playwright/test';
import { E2E_PASSWORD } from '../../playwright.config.ts';
import { Component } from './component.ts';

/** The sign-in page, for a name and password. */
export class SignInPage extends Component {
  get name(): Locator {
    return this.page.getByRole('textbox', { name: 'Name' });
  }

  get password(): Locator {
    return this.page.getByRole('textbox', { name: 'Password' });
  }

  get signInButton(): Locator {
    return this.page.getByRole('button', { name: 'Sign in' });
  }

  get wrongPassword(): Locator {
    return this.page.getByText('Wrong name or password');
  }

  async signIn(password = E2E_PASSWORD, name = 'admin') {
    await this.name.fill(name);
    await this.password.fill(password);
    await this.signInButton.click();
  }
}

/** What's around every page: the main menu and accounts in the sidebar, and the tabs along the bottom on a phone. */
export class Shell extends Component {
  get sidebar(): Locator {
    return this.page.getByRole('complementary');
  }

  get mainMenu(): Locator {
    return this.page.getByRole('navigation', { name: 'Main' });
  }

  /** Goes to a settings page, by way of the list of them. */
  async goToSetting(name: string) {
    await this.go('Settings');
    await this.page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name: new RegExp(`^${escape(name)}`) })
      .click();
    await expect(this.page).toHaveURL(/\/settings\/./);
  }

  /** Goes to a page from the sidebar's menu. */
  async go(name: string) {
    await this.mainMenu.getByRole('link', { name, exact: true }).click();
  }

  /** An account's link in the sidebar, with its balance. */
  account(name: string): Locator {
    return this.sidebar.getByRole('link', { name: new RegExp(`^${escape(name)}`) });
  }

  get pots(): Locator {
    return this.page.getByTestId('pots-nav');
  }

  /** A Monzo pot's link in the sidebar, with its balance. */
  pot(name: string): Locator {
    return this.pots.getByRole('link', { name: new RegExp(`^${escape(name)}`) });
  }

  /** Chooses whether a pot shows in the sidebar. */
  async togglePot(name: string) {
    await this.page.getByRole('button', { name: 'Choose which pots show' }).click();
    await this.page.getByRole('menuitem', { name }).click();
    await this.page.keyboard.press('Escape');
  }

  async signOut() {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }

  /** The tabs along the bottom on a phone. */
  get tabs(): Locator {
    return this.page.getByRole('navigation', { name: 'Tabs' });
  }

  /** Goes to a page from the tabs, or from the More menu for one without a tab. */
  async tab(name: string, { more = false } = {}) {
    if (!more) return this.tabs.getByRole('link', { name }).click();
    await this.tabs.getByRole('button', { name: 'More' }).click();
    await this.page.getByRole('link', { name }).click();
  }

  /** A page's heading. */
  heading(name: string): Locator {
    return this.page.getByRole('heading', { name });
  }
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
