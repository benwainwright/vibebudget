import { hasText } from '@budget/core';
import { expect, type Locator } from '@playwright/test';
import { boxOf, middleOf, spot } from './box.ts';
import { Component } from './component.ts';

type Target = {
  name: string;
  amount: string;
  kind?: 'Weekly' | 'Custom';
  due?: string;
  once?: boolean;
  refill?: boolean;
};

export class BudgetPage extends Component {
  public get readyToAssign(): Locator {
    return this.page.getByTestId('ready-to-assign');
  }

  public get firstGroup(): Locator {
    return this.page.getByTestId(/^group-/).first();
  }

  public get summary(): Locator {
    return this.page.getByRole('region', { name: 'Summary' });
  }

  public get search(): Locator {
    return this.page.getByLabel('Search categories');
  }

  public get uncategorisedLink(): Locator {
    return this.page.getByRole('link', { name: /needs? a category$/ });
  }

  public get moveMoneyPanel(): Locator {
    return this.page.getByRole('dialog', { name: /^(Move money from|Cover) / });
  }

  public async goto(month?: string) {
    await this.page.goto(hasText(month) ? `/budget/${month}` : '/budget');
  }

  public category(name: string): Locator {
    return this.page.getByTestId(`category-${name}`);
  }

  public targetTip(category: string, text: string): Locator {
    return this.category(category).locator(`[data-tip*="${text}"]`);
  }

  public available(name: string): Locator {
    return this.category(name).getByTestId('available');
  }

  public assigned(name: string): Locator {
    return this.page.getByLabel(`Assigned to ${name}`);
  }

  public async assign(name: string, amount: string) {
    await this.assigned(name).fill(amount);
    await this.assigned(name).press('Enter');
  }

  public async dragOutOfAssigned(name: string) {
    const field = await boxOf(this.assigned(name));
    const row = await boxOf(this.category(name));
    await this.page.mouse.move(field.x + field.width - 4, middleOf(field).top);
    await this.page.mouse.down();
    await this.page.mouse.move(field.x + 10, row.y + row.height - 3, { steps: 4 });
    await this.page.mouse.up();
  }

  public groupToggle(name: string): Locator {
    return this.page.getByTestId(`group-${name}`).getByRole('button', { name, exact: true });
  }

  public async tick(name: string, { group = false } = {}) {
    await this.page
      .getByRole('checkbox', {
        name: group ? `Select all of ${name}` : `Select ${name}`,
        exact: true,
      })
      .click();
  }

  public async pressRow(row: Locator) {
    await row.click({ position: spot(3, 3) });
  }

  public categories(group: string) {
    return this.names(this.groupRows(group), 'category-');
  }

  public groups() {
    return this.names(this.page, 'group-');
  }

  public async addGroup(name: string) {
    await this.page.getByRole('button', { name: 'Add group' }).click();
    await this.addNamed('Add group', name);
  }

  public async addCategory(group: string, name: string) {
    await this.page.getByRole('button', { name: `Add category to ${group}`, exact: true }).click();
    await this.addNamed(`Add category to ${group}`, name);
  }

  public async edit(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
    return this.dialog(`Edit ${name}`);
  }

  public async save(panel: Locator) {
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toBeHidden();
  }

  public async keepInPot(name: string, pot: string) {
    const panel = await this.edit(name);
    await this.pick({ within: panel, label: `Pot for ${name}`, name: pot });
    await this.save(panel);
  }

  public async delete({
    name,
    warning,
    moveTo,
  }: {
    name: string;
    warning: string;
    moveTo?: string;
  }) {
    const panel = await this.edit(name);
    await this.settled();
    await panel.getByRole('button', { name: `Delete ${name}` }).click();
    const popover = this.popover(warning);
    if (hasText(moveTo)) {
      await this.pick({
        within: popover,
        label: 'Move its transactions and money to',
        name: moveTo,
      });
    }
    await popover.getByRole('button', { name: 'Delete' }).click();
    await expect(panel).toBeHidden();
  }

  public async rename(from: string, to: string) {
    const panel = await this.edit(from);
    await panel.getByLabel('Name').fill(to);
    await this.save(panel);
  }

  public async hide(name: string) {
    const panel = await this.edit(name);
    await panel.getByRole('switch', { name: 'Hide from the budget' }).click();
    await this.save(panel);
  }

  public async show(name: string) {
    await this.page.getByRole('button', { name: /^Hidden categories/ }).click();
    const panel = this.dialog('Hidden categories');
    await panel.getByRole('button', { name: `Show ${name}`, exact: true }).click();
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toBeHidden();
  }

  public async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  public async dragOnto(name: string, other: string) {
    const handle = this.handle(name);
    const [from, to] = await Promise.all([boxOf(handle), boxOf(this.category(other))]);
    await this.pressOn(from);
    const { left, top } = middleOf(from);
    await this.page.mouse.move(left, top + 10, { steps: 2 });
    await this.page.mouse.move(left, middleOf(to).top, { steps: 15 });
    const target = this.page.locator('tbody', { has: this.category(other) });
    await expect(target.getByTestId(`category-${name}`)).toBeVisible();
    await this.page.mouse.up();
  }

  public async openMoveMoney(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Move money for ${name}` }).click();
    return this.moveMoneyPanel;
  }

  public async move(amount: string, other: { to: string } | { from: string }) {
    const panel = this.moveMoneyPanel;
    await panel.getByLabel('Amount to move').fill(amount);
    await panel
      .getByRole('button', {
        name: 'to' in other ? `Move it to ${other.to}` : `Take it from ${other.from}`,
      })
      .click();
    await expect(panel).toHaveCount(0);
  }

  public async moveMoney({
    name,
    amount,
    other,
  }: {
    name: string;
    amount: string;
    other: { to: string } | { from: string };
  }) {
    await this.openMoveMoney(name);
    await this.move(amount, other);
  }

  public targetProgress(name: string): Locator {
    return this.page.getByRole('progressbar', { name: `Target progress for ${name}` });
  }

  public targetDialog(name: string): Locator {
    return this.dialog(`Target for ${name}`);
  }

  public async openTarget(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Target for ${name}` }).click();
    return this.targetDialog(name);
  }

  public async setTarget({ name, amount, kind, due, once, refill }: Target) {
    const dialog = await this.openTarget(name);
    if (kind) {
      await dialog.getByText(kind, { exact: true }).click();
    }
    await dialog.getByLabel(kind === 'Custom' ? 'Amount' : 'I need').fill(amount);
    if (refill === true) {
      await this.pick({ within: dialog, label: 'Next month I want to', name: /^Refill up to/ });
    }
    if (hasText(due)) {
      await this.pickDate(dialog.getByLabel('Due on'), due);
    }
    if (once === true) {
      await dialog.getByRole('switch', { name: 'Repeat' }).click();
    }
    await dialog.getByRole('button', { name: /^(Save|Add)$/ }).click();
    await expect(dialog).toBeHidden();
  }

  public async snoozeTarget(name: string, isSnoozed = true) {
    const dialog = await this.openTarget(name);
    await dialog
      .getByRole('button', { name: isSnoozed ? /^Snooze in/ : /^Stop snoozing in/ })
      .click();
    await expect(dialog).toBeHidden();
  }

  public async askAgain(name: string) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: /^Ask for .* again$/ }).click();
    await expect(dialog).toBeHidden();
  }

  public async resetTarget(name: string) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: 'Reset to earlier target' }).click();
    await expect(dialog).toBeHidden();
  }

  public async deleteTarget(name: string) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: 'Delete target' }).click();
    await this.page.locator('.ant-popover').getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeHidden();
  }

  public async reset(what: 'available' | 'assigned') {
    await this.page.getByRole('button', { name: 'Reset', exact: true }).click();
    await this.page.getByRole('menuitem', { name: `Reset ${what}` }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  public async resetTicked(what: 'available' | 'overfunded') {
    await this.summary.getByRole('button', { name: `Reset ${what}` }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  public async rebudget() {
    await this.page.getByRole('button', { name: 'Re-budget' }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: 'Re-budget' }).click();
  }

  public async autoBudget() {
    await this.page.getByRole('button', { name: 'Auto budget' }).click();
  }

  public activity(name: string): Locator {
    return this.page.getByRole('link', { name: `Activity in ${name}` });
  }

  public async openActivity(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `What makes up activity in ${name}` }).click();
    return this.page.getByRole('dialog', { name: `Activity in ${name}` });
  }

  public async nextMonth() {
    await this.page.getByRole('button', { name: 'Next month' }).click();
  }

  public async previousMonth() {
    await this.page.getByRole('button', { name: 'Previous month' }).click();
  }

  private groupRows(name: string): Locator {
    return this.page.locator('tbody', { has: this.page.getByTestId(`group-${name}`) });
  }

  private async addNamed(title: string, name: string) {
    const panel = this.dialog(title);
    await panel.getByLabel('Name').fill(name);
    await panel.getByRole('button', { name: 'Add' }).click();
    await expect(panel).toBeHidden();
  }
}
