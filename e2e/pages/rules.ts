import { expect, type Locator } from '@playwright/test';
import { Component, Conditions } from './component.ts';

/** Rules, which categorise and rename transactions. */
export class RulesPage extends Component {
  async goto() {
    await this.page.goto('/rules');
  }

  rule(name: string): Locator {
    return this.page.getByTestId(`rule-${name}`);
  }

  get rules(): Locator {
    return this.page.getByTestId(/^rule-/);
  }

  /** The rules' names, in order. */
  ruleNames() {
    return this.names(this.page, 'rule-');
  }

  /** Opens the dialog for a new rule. */
  async add() {
    await this.page.getByRole('button', { name: 'Add rule' }).click();
    return this.form('Add rule');
  }

  async edit(name: string) {
    await this.page.getByRole('button', { name: `Edit ${name}` }).click();
    return this.form('Edit rule');
  }

  /** A rule's dialog: its name, conditions, what it does, and saving it. */
  form(name: string) {
    const dialog = this.dialog(name);
    return {
      dialog,
      name: dialog.getByLabel('Name'),
      on: dialog.getByLabel('Rule is on'),
      conditions: new Conditions(this.page, dialog),
      renameTo: dialog.getByLabel('Change payee to'),
      matchCount: dialog.getByTestId('match-count'),
      setCategory: (category: string) => this.pick(dialog, 'Set category to', category),
      preview: () => dialog.getByRole('button', { name: 'Preview matches' }).click(),
      save: async () => {
        await dialog.getByRole('button', { name: 'Save rule' }).click();
        await expect(dialog).toBeHidden();
      },
      saveAndApply: () => dialog.getByRole('button', { name: 'Save and apply' }).click(),
    };
  }

  isOn(name: string): Locator {
    return this.page.getByLabel(`${name} is on`);
  }

  async moveUp(name: string) {
    await this.page.getByRole('button', { name: `Move ${name} up` }).click();
  }

  async applyRules() {
    await this.page.getByRole('button', { name: 'Apply rules' }).click();
  }

  async delete(name: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  }
}
