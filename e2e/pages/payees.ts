import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class PayeesPage extends Component {
  async goto() {
    await this.page.goto('/settings/payees');
  }

  payee(name: string): Locator {
    return this.page.getByTestId(`payee-${name}`);
  }

  async search(text: string) {
    await this.page.getByLabel('Search payees').fill(text);
  }

  async tag(name: string, tag: string) {
    const box = this.page.getByLabel(`Tags for ${name}`, { exact: true });
    await box.fill(tag);
    await box.press('Enter');
    await this.page.keyboard.press('Escape');
  }

  async checkForDuplicates() {
    await this.page.getByRole('button', { name: 'Check for duplicates' }).click();
  }

  suggestion(name: string): Locator {
    return this.page.getByRole('list', { name: 'Payees to merge' }).getByRole('listitem', { name });
  }

  async mergeSuggestion(name: string) {
    await this.suggestion(name).getByRole('button', { name: 'Merge' }).click();
    await this.page.getByRole('form', { name: 'Merge payees' }).getByRole('button', { name: 'Merge', exact: true }).click();
  }

  async notTheSame(name: string, leaveOut?: string) {
    await this.suggestion(name)
      .getByRole('button', { name: leaveOut ? `Leave ${leaveOut} out` : 'Not the same' })
      .click();
  }

  async merge(names: string[], keep: string) {
    for (const name of names) await this.page.getByLabel(`Choose ${name}`).click();
    await this.page.getByRole('button', { name: `Merge ${String(names.length)} payees` }).click();
    await this.page.getByRole('combobox', { name: 'Name to keep' }).fill(keep);
    await this.page.getByRole('button', { name: 'Merge', exact: true }).click();
  }
}
