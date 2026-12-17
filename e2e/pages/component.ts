import type { Locator, Page } from '@playwright/test';

/**
 * What every page object shares: the browser page, and the Ant Design
 * pieces that open outside the part of the page they belong to, such as
 * the lists of a select, popovers and notices.
 */
export class Component {
  constructor(readonly page: Page) {}

  /** An option in the open select's list: one named exactly, or one whose name starts with a pattern. */
  option(name: string | RegExp): Locator {
    return typeof name === 'string'
      ? this.page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${name}"]`)
      : this.page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: name });
  }

  /** Waits for opening dialogs and other animations to finish. */
  async settled() {
    // Spinners and loading shimmer go round forever, so only ones that end count.
    await this.page.waitForFunction(
      'document.getAnimations().every((animation) => animation.effect?.getComputedTiming().iterations === Infinity)',
    );
  }

  /** Picks an option from the select with this label, within part of the page. */
  async pick(within: Locator | Page, label: string, name: string | RegExp) {
    // A dialog takes focus once it has finished opening, which would close a list opened before then.
    await this.settled();
    await within.getByLabel(label, { exact: true }).click();
    await this.option(name).click();
  }

  /** The notice the app shows after something works. */
  notice(text: string | RegExp): Locator {
    return this.page.locator('.ant-message, .ant-notification').getByText(text);
  }

  dialog(name: string): Locator {
    return this.page.getByRole('dialog', { name });
  }

  /** A popover the page has made, open or not, holding this text. */
  popover(text: string): Locator {
    return this.page.locator('.ant-popover').filter({ hasText: text });
  }

  /** The popover that's open. */
  openPopover(): Locator {
    return this.page.locator('.ant-popover:not(.ant-popover-hidden)');
  }

  /** The names in a list of rows whose test ids are a prefix and then the name, in the order shown. */
  names(within: Locator | Page, prefix: string): Promise<(string | undefined)[]> {
    return within
      .getByTestId(new RegExp(`^${prefix}`))
      .evaluateAll((rows, length) => rows.map((row) => row.getAttribute('data-testid')?.slice(length)), prefix.length);
  }
}

/** The conditions a rule or scheduled transaction matches, in its dialog. */
export class Conditions extends Component {
  constructor(
    page: Page,
    readonly root: Locator,
  ) {
    super(page);
  }

  condition(index: number): Locator {
    return this.root.getByTestId(`condition-${index}`);
  }

  text(index: number): Locator {
    return this.condition(index).getByLabel('Text');
  }

  from(index: number): Locator {
    return this.condition(index).getByLabel('From £');
  }

  to(index: number): Locator {
    return this.condition(index).getByLabel('To £');
  }

  /** Adds a condition of a type, such as Amount. */
  async add(type: string) {
    const index = await this.root.getByTestId(/^condition-\d+$/).count();
    await this.root.getByRole('button', { name: 'Add condition' }).click();
    await this.pick(this.condition(index), 'Type', type);
  }
}
