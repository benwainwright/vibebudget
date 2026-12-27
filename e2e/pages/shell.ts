import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class Shell extends Component {
  public get sidebar(): Locator {
    return this.page.getByRole('complementary');
  }

  public get mainMenu(): Locator {
    return this.page.getByRole('navigation', { name: 'Main' });
  }

  public get pots(): Locator {
    return this.page.getByTestId('pots-nav');
  }

  public get tabs(): Locator {
    return this.page.getByRole('navigation', { name: 'Tabs' });
  }

  public async goToSetting(name: string) {
    await this.go('Settings');
    await this.page
      .getByRole('navigation', { name: 'Settings' })
      .getByRole('link', { name })
      .click();
    await expect(this.page).toHaveURL(/\/settings\/./);
  }

  public async go(name: string) {
    await this.mainMenu.getByRole('link', { name, exact: true }).click();
  }

  public account(name: string): Locator {
    return this.sidebar.getByRole('link', { name });
  }

  public pot(name: string): Locator {
    return this.pots.getByRole('link', { name });
  }

  public async togglePot(name: string) {
    await this.page.getByRole('button', { name: 'Choose which pots show' }).click();
    await this.page.getByRole('menuitemcheckbox', { name }).click();
    await this.page.keyboard.press('Escape');
  }

  public async showHidden(what: 'accounts' | 'pots') {
    await this.sidebar.getByText(`Hidden ${what} (`).click();
  }

  public async signOut() {
    await this.page.getByRole('button', { name: 'Sign out' }).click();
  }

  public async tab(name: string, { more = false } = {}) {
    if (!more) {
      return this.tabs.getByRole('link', { name }).click();
    }
    await this.tabs.getByRole('button', { name: 'More' }).click();
    await this.page.getByRole('link', { name }).click();
  }

  public heading(name: string): Locator {
    return this.page.getByRole('heading', { name, level: 1 });
  }
}
