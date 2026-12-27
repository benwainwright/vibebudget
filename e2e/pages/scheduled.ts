import { expect, type Locator } from '@playwright/test';
import { Component, queryBox } from './component.ts';

export class ScheduledPage extends Component {
  public async goto() {
    await this.page.goto('/settings/scheduled');
  }

  public schedule(name: string): Locator {
    return this.page.getByTestId(`recurring-${name}`);
  }

  public scheduleNames() {
    return this.names(this.page, 'recurring-');
  }

  public async add() {
    await this.page.getByRole('button', { name: 'Add scheduled payment' }).click();
    return this.form('Add scheduled payment');
  }

  public async edit(name: string) {
    await this.page.getByRole('button', { name: `Edit ${name}` }).click();
    return this.form(`Edit ${name}`);
  }

  public async scheduleFound(name: string) {
    await this.page.getByRole('button', { name: 'Find possible scheduled payments' }).click();
    await this.dialog('Possible scheduled payments')
      .getByTestId(`suggestion-${name}`)
      .getByRole('button', { name: `Add ${name}` })
      .click();
    return this.form('Add scheduled payment');
  }

  public form(name: string) {
    const dialog = this.dialog(name);
    return {
      dialog,
      name: dialog.getByLabel('Name'),
      amount: dialog.getByLabel('Amount', { exact: true }),
      date: dialog.getByLabel('Date of one payment', { exact: true }),
      next: dialog.getByLabel('Next payment', { exact: true }),
      query: queryBox(dialog),
      repeatEvery: async (count: string, unit: string) => {
        await this.pick({ within: dialog, label: 'How often', name: 'Custom' });
        await dialog.getByLabel('Every', { exact: true }).fill(count);
        await this.pick({ within: dialog, label: 'Unit', name: unit });
      },
      setCategory: (category: string) => this.pick({ within: dialog, label: 'Category (optional)', name: category }),
      save: async () => {
        await dialog.getByRole('button', { name: /^(Save|Add)$/ }).click();
        await expect(dialog).toBeHidden();
      },
    };
  }

  public async matches(name: string, count: string) {
    await this.schedule(name).getByRole('link', { name: count }).click();
  }

  public async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  public async cancel(name: string) {
    await this.page.getByRole('button', { name: `Stop ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Stop it' }).click();
  }

  public async toggleInactive() {
    await this.page.getByLabel('Show inactive').click();
  }

  public async sortBy(column: string) {
    await this.page.getByRole('columnheader', { name: column }).click();
  }

  public async delete(name: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  }
}
