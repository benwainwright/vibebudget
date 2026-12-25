import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** Payees: searching them, tagging them, and merging some into one. */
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

  /** Adds a tag to a payee. */
  async tag(name: string, tag: string) {
    const box = this.page.getByLabel(`Tags for ${name}`, { exact: true });
    await box.fill(tag);
    await box.press('Enter');
    await this.page.keyboard.press('Escape');
  }

  /** Looks for payees that may be one under several names. */
  async checkForDuplicates() {
    await this.page.getByRole('button', { name: 'Check for duplicates' }).click();
  }

  /** A suggestion to merge, by the most used of its names. */
  suggestion(name: string): Locator {
    return this.page.getByRole('list', { name: 'Payees to merge' }).getByRole('listitem', { name });
  }

  /** Merges what a suggestion has, keeping its most used name. */
  async mergeSuggestion(name: string) {
    await this.suggestion(name).getByRole('button', { name: 'Merge' }).click();
    await this.page.getByRole('form', { name: 'Merge payees' }).getByRole('button', { name: 'Merge', exact: true }).click();
  }

  /** Says a suggestion's payees aren't one, or that only one of its names isn't. */
  async notTheSame(name: string, leaveOut?: string) {
    await this.suggestion(name)
      .getByRole('button', { name: leaveOut ? `Leave ${leaveOut} out` : 'Not the same' })
      .click();
  }

  /** Merges payees into one, with a name to keep. */
  async merge(names: string[], keep: string) {
    for (const name of names) await this.page.getByLabel(`Choose ${name}`).click();
    await this.page.getByRole('button', { name: `Merge ${String(names.length)} payees` }).click();
    await this.page.getByRole('combobox', { name: 'Name to keep' }).fill(keep);
    await this.page.getByRole('button', { name: 'Merge', exact: true }).click();
  }
}
