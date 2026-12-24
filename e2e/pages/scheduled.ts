import { expect, type Locator } from '@playwright/test';
import { Component, queryBox } from './component.ts';

/** Scheduled transactions, found in past payments or added by hand. */
export class ScheduledPage extends Component {
  async goto() {
    await this.page.goto('/settings/scheduled');
  }

  schedule(name: string): Locator {
    return this.page.getByTestId(`recurring-${name}`);
  }

  /** The schedules' names, in order. */
  scheduleNames() {
    return this.names(this.page, 'recurring-');
  }

  async add() {
    await this.page.getByRole('button', { name: 'Add scheduled transaction' }).click();
    return this.form('Add scheduled transaction');
  }

  async edit(name: string) {
    await this.page.getByRole('button', { name: `Edit ${name}` }).click();
    return this.form('Edit scheduled transaction');
  }

  /** Schedules a payment found in past transactions, opening the dialog to add it. */
  async scheduleFound(name: string) {
    await this.page.getByRole('button', { name: 'Find possible schedules' }).click();
    await this.dialog('Possible scheduled transactions')
      .getByTestId(`suggestion-${name}`)
      .getByRole('button', { name: 'Schedule it' })
      .click();
    return this.form('Add scheduled transaction');
  }

  /** A scheduled transaction's dialog. */
  form(name: string) {
    const dialog = this.dialog(name);
    return {
      dialog,
      name: dialog.getByLabel('Name'),
      amount: dialog.getByLabel('Amount', { exact: true }),
      date: dialog.getByLabel('Date of one payment'),
      next: dialog.getByLabel('Next payment'),
      query: queryBox(dialog),
      repeatEvery: async (count: string, unit: string) => {
        await this.pick(dialog, 'How often', 'Custom');
        await dialog.getByLabel('Every', { exact: true }).fill(count);
        await this.pick(dialog, 'Unit', unit);
      },
      setCategory: (category: string) => this.pick(dialog, 'Category (optional)', category),
      save: async () => {
        await dialog.getByRole('button', { name: 'Save scheduled transaction' }).click();
        await expect(dialog).toBeHidden();
      },
    };
  }

  /** The transactions a schedule has matched. */
  async matches(name: string, count: string) {
    await this.schedule(name).getByRole('link', { name: count }).click();
  }

  async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  /** Ends a schedule today, after confirming. */
  async cancel(name: string) {
    await this.page.getByRole('button', { name: `Cancel ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Cancel it' }).click();
  }

  /** Shows or hides schedules with nothing more due. */
  async toggleInactive() {
    await this.page.getByLabel('Show inactive').click();
  }

  /** Sorts by a column, or the other way if it already is. */
  async sortBy(column: string) {
    await this.page.getByRole('columnheader', { name: column }).click();
  }

  async delete(name: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  }
}
