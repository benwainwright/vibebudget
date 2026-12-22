import { expect, type Locator, type Page } from '@playwright/test';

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
    // The list grows as it opens, so a click before then can land between two options and pick neither.
    await expect(this.option(name)).toBeVisible();
    await this.settled();
    await this.option(name).click();
  }

  /** The handle an item of a sortable list is dragged by. */
  handle(name: string, within: Locator | Page = this.page): Locator {
    return within.getByRole('button', { name: `Move ${name}`, exact: true });
  }

  /** Drags an item of a sortable list by its handle up a place, as a mouse would. */
  async dragUp(within: Locator | Page, name: string) {
    const handle = this.handle(name, within);
    const item = handle.locator('xpath=ancestor::*[@data-dragging][1]');
    const [from, box] = await Promise.all([handle.boundingBox(), item.boundingBox()]);
    const x = from!.x + from!.width / 2;
    const y = from!.y + from!.height / 2;
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(x, y - 10, { steps: 2 });
    await this.page.mouse.move(x, y - box!.height, { steps: 10 });
    await this.page.mouse.up();
    // Dropped, and settled in its new place, before anything else: a second
    // drag or a click straight after can otherwise land mid-animation.
    await expect(item).toHaveAttribute('data-dragging', 'false');
    await expect.poll(async () => (await handle.boundingBox())!.y).toBeLessThan(from!.y - box!.height / 2);
    const top = async () => (await handle.boundingBox())!.y;
    await expect
      .poll(async () => {
        const before = await top();
        await this.page.waitForTimeout(100);
        return (await top()) - before;
      })
      .toBe(0);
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

/** The query a rule or scheduled transaction matches transactions with, in its dialog. */
export function queryBox(dialog: Locator): Locator {
  return dialog.getByRole('combobox', { name: 'Query' });
}
