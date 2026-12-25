import { expect, type Locator, type Page } from '@playwright/test';

export class Component {
  constructor(readonly page: Page) {}

  option(name: string | RegExp): Locator {
    return typeof name === 'string'
      ? this.page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${name}"]`)
      : this.page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: name });
  }

  async settled() {
    await this.page.waitForFunction(
      'document.getAnimations().every((animation) => animation.effect?.getComputedTiming().iterations === Infinity)',
    );
  }

  async pick({ within, label, name }: { within: Locator | Page; label: string; name: string | RegExp }) {
    await this.settled();
    await within.getByLabel(label, { exact: true }).click();
    await expect(this.option(name)).toBeVisible();
    await this.settled();
    await this.option(name).click();
  }

  handle(name: string, within: Locator | Page = this.page): Locator {
    return within.getByRole('button', { name: `Move ${name}`, exact: true });
  }

  async dragUp(within: Locator | Page, name: string) {
    const handle = this.handle(name, within);
    const item = handle.locator('xpath=ancestor::*[@data-dragging][1]');
    const [from, box] = await Promise.all([handle.boundingBox(), item.boundingBox()]);
    const fromX = from!.x + from!.width / 2;
    const fromY = from!.y + from!.height / 2;
    await this.page.mouse.move(fromX, fromY);
    await this.page.mouse.down();
    await this.page.mouse.move(fromX, fromY - 10, { steps: 2 });
    await this.page.mouse.move(fromX, fromY - box!.height, { steps: 10 });
    await this.page.mouse.up();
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

  notice(text: string | RegExp): Locator {
    return this.page.locator('.ant-message, .ant-notification').getByText(text);
  }

  dialog(name: string): Locator {
    return this.page.getByRole('dialog', { name });
  }

  popover(text: string): Locator {
    return this.page.locator('.ant-popover').filter({ hasText: text });
  }

  openPopover(): Locator {
    return this.page.locator('.ant-popover:not(.ant-popover-hidden)');
  }

  names(within: Locator | Page, prefix: string): Promise<(string | undefined)[]> {
    return within
      .getByTestId(new RegExp(`^${prefix}`))
      .evaluateAll((rows, length) => rows.map((row) => row.getAttribute('data-testid')?.slice(length)), prefix.length);
  }
}

export function queryBox(dialog: Locator): Locator {
  return dialog.getByRole('combobox', { name: 'Query' });
}
