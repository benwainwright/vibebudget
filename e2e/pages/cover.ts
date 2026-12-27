import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class CoverPage extends Component {
  public get need(): Locator {
    return this.page.getByTestId('cover-need');
  }

  public get amount(): Locator {
    return this.page.getByLabel('Amount to move');
  }

  public groups(): Promise<string[]> {
    return this.page
      .getByRole('list', { name: 'Take it from' })
      .locator('.picker-group')
      .allTextContents();
  }

  public async takeFrom(name: string) {
    await this.source(name).click();
  }

  public source(name: string): Locator {
    return this.page.getByRole('button', { name: `Take it from ${name}` });
  }
}
