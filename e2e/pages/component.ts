import { middleOf, boxOf, spot, type Box } from './box.ts';
import { expect, type Locator, type Page } from '@playwright/test';

const PHONE_BELOW = 576;

export class Component {
  public constructor(public readonly page: Page) {}

  public option(name: string | RegExp): Locator {
    return typeof name === 'string'
      ? this.page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${name}"]`)
      : this.page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: name });
  }

  public async settled() {
    await this.page.waitForFunction(
      'document.getAnimations().every((animation) => animation.effect?.getComputedTiming().iterations === Infinity)',
    );
  }

  public async pick({ within, label, name }: { within: Locator | Page; label: string; name: string | RegExp }) {
    await expect(this.page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
    await this.settled();
    await within.getByLabel(label, { exact: true }).click();
    await expect(this.option(name)).toBeVisible();
    await this.settled();
    await this.option(name).click();
  }

  public async pickDate(field: Locator, isoDate: string) {
    const calendar = this.page.locator('.ant-picker-dropdown:visible');
    await field.fill(isoDate);
    await expect(calendar).toBeVisible();
    await this.settled();
    await field.press('Tab');
    await expect(calendar).toHaveCount(0);
  }

  public handle(name: string, within: Locator | Page = this.page): Locator {
    return within.getByRole('button', { name: `Move ${name}`, exact: true });
  }

  public async dragUp(within: Locator | Page, name: string) {
    const handle = this.handle(name, within);
    const item = handle.locator('xpath=ancestor::*[@data-dragging][1]');
    const [from, box] = await Promise.all([boxOf(handle), boxOf(item)]);
    await this.pressOn(from);
    const { left, top } = middleOf(from);
    await this.page.mouse.move(left, top - 10, { steps: 2 });
    await this.page.mouse.move(left, top - box.height, { steps: 10 });
    await this.page.mouse.up();
    await expect(item).toHaveAttribute('data-dragging', 'false');
    await expect.poll(async () => middleOf(await boxOf(handle)).top).toBeLessThan(top - box.height / 2);
    await this.settled();
  }

  public async pickCategory(choice: { within: Locator | Page; label: string; name: string }) {
    if (await this.isOnPhone()) {
      await choice.within.getByLabel(choice.label, { exact: true }).click();
      await this.page.getByRole('option', { name: choice.name }).click();
      return;
    }
    await this.pick(choice);
  }

  public isOnPhone(): Promise<boolean> {
    return this.page.evaluate((limit) => innerWidth < limit, PHONE_BELOW);
  }

  public async pressOn(box: Box) {
    const { left, top } = middleOf(box);
    await this.page.mouse.move(left, top);
    await this.page.mouse.down();
  }

  public async openMore(name: string) {
    const button = this.page.getByRole('button', { name: `More for ${name}`, exact: true });
    await expect(button).toBeEnabled();
    const isForKeyboard = await button.evaluate((element) => getComputedStyle(element).pointerEvents === 'none');
    if (isForKeyboard) {
      const row = button.locator('xpath=ancestor::*[self::tr or @role="listitem"][1]');
      await row.click({ button: 'right', position: spot(3, 3) });
    } else {
      await button.click();
    }
  }

  public async chooseMore(name: string, item: string | RegExp) {
    await this.openMore(name);
    await this.page.getByRole('menuitem', { name: item }).click();
  }

  public async confirmBubble(name: string) {
    await this.openPopover().getByRole('button', { name, exact: true }).click();
  }

  public notice(text: string | RegExp): Locator {
    return this.page.locator('.ant-message, .ant-notification').getByText(text);
  }

  public async undo(text: string) {
    await this.page.locator('.ant-notification-notice').filter({ hasText: text }).getByRole('button', { name: 'Undo' }).click();
  }

  public dialog(name: string | RegExp): Locator {
    return this.page.getByRole('dialog', { name });
  }

  public async closePanel(name: string) {
    const panel = this.dialog(name);
    await expect(panel).toBeVisible();
    await this.settled();
    await panel.getByRole('button', { name: 'Close' }).first().click();
    await expect(panel).toBeHidden();
  }

  public popover(text: string): Locator {
    return this.page.locator('.ant-popover').filter({ hasText: text });
  }

  public openPopover(): Locator {
    return this.page.locator('.ant-popover:not(.ant-popover-hidden)');
  }

  public names(within: Locator | Page, prefix: string): Promise<(string | undefined)[]> {
    return within
      .locator(`[data-testid^="${prefix}"]`)
      .evaluateAll((rows, length) => rows.map((row) => (row as HTMLElement).dataset['testid']?.slice(length)), prefix.length);
  }
}

export function queryBox(dialog: Locator): Locator {
  return dialog.getByRole('combobox', { name: 'Query' });
}
