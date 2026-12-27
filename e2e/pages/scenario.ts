import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class ScenarioEditor extends Component {
  public get grid(): Locator {
    return this.page.getByRole('table', { name: 'What each category needs' });
  }

  public amount(category: string, month: number): Locator {
    return this.grid
      .getByRole('row')
      .filter({ has: this.page.getByRole('rowheader', { name: category, exact: true }) })
      .getByRole('button')
      .nth(month);
  }

  public income(name: string): Locator {
    return this.page.getByTestId(`income-${name}`);
  }

  public async goto() {
    await this.page.goto('/forecast');
  }

  public async toggleGroup(name: string) {
    await this.grid.getByRole('button', { name, exact: true }).click();
  }

  public async justThisMonth() {
    await this.page.getByRole('switch', { name: /^Just / }).click();
  }

  public async create() {
    await this.page.getByRole('button', { name: 'Add scenario' }).click();
    await expect(this.grid).toBeVisible();
    await this.settled();
  }

  public async edit() {
    await this.page.getByRole('button', { name: 'Edit scenario' }).click();
    await expect(this.grid).toBeVisible();
    await this.settled();
  }

  public async fill(fields: Record<string, string>) {
    const form = this.page.getByRole('dialog').last();
    for (const [label, value] of Object.entries(fields)) {
      await form.getByLabel(label, { exact: true }).fill(value);
    }
  }

  public async press(name: string | RegExp) {
    await this.settled();
    await this.page.getByRole('dialog').last().getByRole('button', { name, exact: true }).click();
    await this.settled();
  }

  public async delete(name: string) {
    await this.press(`Delete ${name}`);
    await this.confirmBubble('Delete');
  }

  public async saveForm() {
    await this.press(/^(Save|Add)$/);
  }

  public async save(name: string) {
    await this.page.getByRole('dialog').getByLabel('Name', { exact: true }).fill(name);
    await this.saveForm();
    await expect(this.grid).toBeHidden();
  }

  public async forecast(name: string) {
    await this.pick({ within: this.page, label: 'Forecast of', name });
  }
}
