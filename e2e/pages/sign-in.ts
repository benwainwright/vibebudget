import { type Locator } from '@playwright/test';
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
