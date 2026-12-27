import { hasText } from '@budget/core';
import { type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class PayeesPage extends Component {
  public async goto() {
    await this.page.goto('/settings/payees');
  }

  public payee(name: string): Locator {
    return this.page.getByTestId(`payee-${name}`);
  }

  public async openTransactions(name: string) {
    await this.payee(name).getByRole('link', { name, exact: true }).click();
  }

  public async search(text: string) {
    await this.page.getByLabel('Search payees').fill(text);
  }

  public async tag(name: string, tag: string) {
    const box = this.page.getByLabel(`Tags for ${name}`, { exact: true });
    await box.fill(tag);
    await box.press('Enter');
    await this.page.keyboard.press('Escape');
  }

  public async checkForDuplicates() {
    await this.page.getByRole('button', { name: 'Check for duplicates' }).click();
  }

  public suggestion(name: string): Locator {
    return this.page.getByRole('list', { name: 'Payees to merge' }).getByRole('listitem', { name });
  }

  public async mergeSuggestion(name: string) {
    await this.suggestion(name).getByRole('button', { name: 'Merge' }).click();
    await this.page.getByRole('form', { name: 'Merge payees' }).getByRole('button', { name: 'Merge', exact: true }).click();
  }

  public async notTheSame(name: string, leaveOut?: string) {
    await this.suggestion(name)
      .getByRole('button', { name: hasText(leaveOut) ? `Leave ${leaveOut} out` : 'Not the same' })
      .click();
  }

  public async mergeChosen() {
    await this.page.getByRole('toolbar', { name: 'Chosen payees' }).getByRole('button', { name: 'Merge' }).click();
  }

  public async merge(names: string[], keep: string) {
    for (const name of names) {
      await this.page.getByLabel(`Choose ${name}`, { exact: true }).click();
    }
    await this.mergeChosen();
    const name = this.page.getByRole('combobox', { name: 'Name to keep' });
    await name.fill(keep);
    await name.blur();
    await this.confirmMerge();
  }

  public async openRename(name: string) {
    await this.page.getByLabel(`Choose ${name}`, { exact: true }).click();
    await this.page.getByRole('toolbar', { name: 'Chosen payees' }).getByRole('button', { name: 'Rename' }).click();
  }

  public async rename(name: string, newName: string) {
    await this.openRename(name);
    const form = this.page.getByRole('form', { name: 'Rename payee' });
    await form.getByLabel(`New name for ${name}`).fill(newName);
    await form.getByRole('button', { name: 'Rename', exact: true }).click();
  }

  public async confirmMerge() {
    await this.page.getByRole('form', { name: 'Merge payees' }).getByRole('button', { name: 'Merge', exact: true }).click();
  }
}
