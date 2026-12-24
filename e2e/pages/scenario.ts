import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Making and changing a scenario, which slides in over the forecast. */
export class ScenarioEditor extends Component {
  get grid(): Locator {
    return this.page.getByRole('table', { name: 'What each category needs' });
  }

  /** What a category needs in one of the grid's months, counting from this one. */
  amount(category: string, month: number): Locator {
    return this.grid
      .getByRole('row')
      .filter({ has: this.page.getByRole('cell', { name: category, exact: true }) })
      .getByRole('button')
      .nth(month);
  }

  async create() {
    await this.page.getByRole('button', { name: 'Create scenario' }).click();
    await expect(this.grid).toBeVisible();
    await this.settled();
  }

  async edit() {
    await this.page.getByRole('button', { name: 'Edit scenario' }).click();
    await expect(this.grid).toBeVisible();
    await this.settled();
  }

  /** Fills in the payment, income or target form that's open. */
  async fill(fields: Record<string, string>) {
    const form = this.page.getByRole('dialog').last();
    for (const [label, value] of Object.entries(fields)) await form.getByLabel(label, { exact: true }).fill(value);
  }

  async press(name: string) {
    await this.settled();
    await this.page.getByRole('dialog').last().getByRole('button', { name, exact: true }).click();
    await this.settled();
  }

  async save(name: string) {
    await this.page.getByRole('dialog').getByLabel('Name', { exact: true }).fill(name);
    await this.press('Save scenario');
    await expect(this.grid).toBeHidden();
  }

  /** Forecasts the budget, or a scenario by name. */
  async forecast(name: string) {
    await this.pick(this.page, 'Forecast of', name);
  }
}
