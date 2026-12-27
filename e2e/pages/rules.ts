import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class RulesPage extends Component {
  public get rules(): Locator {
    return this.page.getByTestId(/^rule-/);
  }

  public async goto() {
    await this.page.goto('/settings/rules');
  }

  public rule(name: string): Locator {
    return this.page.getByTestId(`rule-${name}`);
  }

  public ruleNames() {
    return this.names(this.page, 'rule-');
  }

  public async add() {
    await this.page.getByRole('button', { name: 'Add rule' }).click();
    return this.form('Add rule');
  }

  public async edit(name: string) {
    await this.page.getByRole('button', { name: `Edit ${name}` }).click();
    return this.form(`Edit ${name}`);
  }

  public form(name: string) {
    const dialog = this.dialog(name);
    return {
      dialog,
      name: dialog.getByLabel('Name'),
      on: dialog.getByLabel('Rule is on'),
      statement: dialog.getByRole('combobox', { name: 'Rule' }),
      matchCount: dialog.getByTestId('match-count'),
      preview: () => dialog.getByRole('button', { name: 'Preview matches' }).click(),
      save: async () => {
        await dialog.getByRole('button', { name: /^(Save|Add)$/ }).click();
        await expect(dialog).toBeHidden();
      },
      saveAndApply: () => dialog.getByRole('button', { name: /^(Save|Add) and apply$/ }).click(),
    };
  }

  public isOn(name: string): Locator {
    return this.page.getByLabel(`${name} is on`);
  }

  public async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  public async applyRules() {
    await this.page.getByRole('button', { name: 'Apply rules' }).click();
  }

  public async delete(name: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
  }
}
