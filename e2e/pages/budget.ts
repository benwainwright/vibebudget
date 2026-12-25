import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

export class BudgetPage extends Component {
  private groupRows(name: string): Locator {
    return this.page.locator('tbody', { has: this.page.getByTestId(`group-${name}`) });
  }

  private async addNamed(title: string, name: string) {
    const panel = this.dialog(title);
    await panel.getByLabel('Name').fill(name);
    await panel.getByRole('button', { name: 'Add' }).click();
    await expect(panel).toBeHidden();
  }

  async goto(month?: string) {
    await this.page.goto(month ? `/budget/${month}` : '/budget');
  }

  get readyToAssign(): Locator {
    return this.page.getByTestId('ready-to-assign');
  }

  category(name: string): Locator {
    return this.page.getByTestId(`category-${name}`);
  }

  available(name: string): Locator {
    return this.category(name).getByTestId('available');
  }

  assigned(name: string): Locator {
    return this.page.getByLabel(`Assigned to ${name}`);
  }

  async assign(name: string, amount: string) {
    await this.assigned(name).fill(amount);
    await this.assigned(name).press('Enter');
  }

  get firstGroup(): Locator {
    return this.page.getByTestId(/^group-/).first();
  }

  groupToggle(name: string): Locator {
    return this.page.getByTestId(`group-${name}`).getByRole('button', { name, exact: true });
  }

  async tick(name: string, { group = false } = {}) {
    await this.page.getByRole('checkbox', { name: group ? `Select all of ${name}` : `Select ${name}`, exact: true }).click();
  }

  async pressRow(row: Locator) {
    await row.click({ position: { x: 3, y: 3 } });
  }

  get summary(): Locator {
    return this.page.getByRole('region', { name: 'Summary' });
  }

  get search(): Locator {
    return this.page.getByLabel('Search categories');
  }

  get uncategorisedLink(): Locator {
    return this.page.getByRole('link', { name: 'Categorise them' });
  }

  categories(group: string) {
    return this.names(this.groupRows(group), 'category-');
  }

  groups() {
    return this.names(this.page, 'group-');
  }

  async addGroup(name: string) {
    await this.page.getByRole('button', { name: 'Add group' }).click();
    await this.addNamed('New category group', name);
  }

  async addCategory(group: string, name: string) {
    await this.page.getByRole('button', { name: `Add a category to ${group}`, exact: true }).click();
    await this.addNamed(`New category in ${group}`, name);
  }

  async edit(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
    return this.dialog(`Edit ${name}`);
  }

  async save(panel: Locator) {
    await panel.getByRole('button', { name: 'Save' }).click();
    await expect(panel).toBeHidden();
  }

  async keepInPot(name: string, pot: string) {
    const panel = await this.edit(name);
    await this.pick({ within: panel, label: `Pot for ${name}`, name: pot });
    await this.save(panel);
  }

  async delete({ name, warning, moveTo }: { name: string; warning: string; moveTo?: string }) {
    const panel = await this.edit(name);
    await this.settled();
    await panel.getByRole('button', { name: `Delete ${name}` }).click();
    const popover = this.popover(warning);
    if (moveTo) await this.pick({ within: popover, label: 'Move its transactions and money to', name: moveTo });
    await popover.getByRole('button', { name: 'Delete' }).click();
    await expect(panel).toBeHidden();
  }

  async rename(from: string, to: string) {
    const panel = await this.edit(from);
    await panel.getByLabel('Name').fill(to);
    await this.save(panel);
  }

  async hide(name: string) {
    const panel = await this.edit(name);
    await panel.getByRole('switch', { name: 'Hide from the budget' }).click();
    await this.save(panel);
  }

  async show(name: string) {
    await this.page.getByRole('button', { name: /^Hidden categories/ }).click();
    const panel = this.dialog('Hidden categories');
    await panel.getByRole('button', { name: `Show ${name}`, exact: true }).click();
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toBeHidden();
  }

  async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  async dragOnto(name: string, other: string) {
    const handle = this.handle(name);
    const [from, to] = await Promise.all([handle.boundingBox(), this.category(other).boundingBox()]);
    const fromX = from!.x + from!.width / 2;
    const fromY = from!.y + from!.height / 2;
    await this.page.mouse.move(fromX, fromY);
    await this.page.mouse.down();
    await this.page.mouse.move(fromX, fromY + 10, { steps: 2 });
    await this.page.mouse.move(fromX, to!.y + to!.height / 2, { steps: 15 });
    const target = this.page.locator('tbody', { has: this.category(other) });
    await expect(target.getByTestId(`category-${name}`)).toBeVisible();
    await this.page.mouse.up();
  }

  async openMoveMoney(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Move money for ${name}` }).click();
    return this.moveMoneyPanel;
  }

  async move(amount: string, other: { to: string } | { from: string }) {
    const panel = this.moveMoneyPanel;
    await panel.getByLabel('Amount to move').fill(amount);
    await panel.getByRole('button', { name: 'to' in other ? `Move it to ${other.to}` : `Take it from ${other.from}`, exact: true }).click();
    await expect(panel).toHaveCount(0);
  }

  async moveMoney({ name, amount, other }: { name: string; amount: string; other: { to: string } | { from: string } }) {
    await this.openMoveMoney(name);
    await this.move(amount, other);
  }

  get moveMoneyPanel(): Locator {
    return this.page.getByRole('dialog', { name: /^(Move money from|Cover) / });
  }

  targetProgress(name: string): Locator {
    return this.page.getByRole('progressbar', { name: `Target progress for ${name}` });
  }

  targetDialog(name: string): Locator {
    return this.dialog(`Target for ${name}`);
  }

  async openTarget(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Target for ${name}` }).click();
    return this.targetDialog(name);
  }

  async setTarget(
    name: string,
    amount: string,
    { kind, due, once, refill }: { kind?: 'Weekly' | 'Custom'; due?: string; once?: boolean; refill?: boolean } = {},
  ) {
    const dialog = await this.openTarget(name);
    if (kind) await dialog.getByText(kind, { exact: true }).click();
    await dialog.getByLabel(kind === 'Custom' ? 'Amount' : 'I need').fill(amount);
    if (refill) await this.pick({ within: dialog, label: 'Next month I want to', name: /^Refill up to/ });
    if (due) await dialog.getByLabel('Due on').fill(due);
    if (once) await dialog.getByRole('switch', { name: 'Repeat' }).click();
    await dialog.getByRole('button', { name: 'Save target' }).click();
    await expect(dialog).toBeHidden();
  }

  async snoozeTarget(name: string, isSnoozed = true) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: isSnoozed ? /^Snooze in/ : /^Stop snoozing in/ }).click();
    await expect(dialog).toBeHidden();
  }

  async resetTarget(name: string) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: 'Reset to earlier target' }).click();
    await expect(dialog).toBeHidden();
  }

  async deleteTarget(name: string) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect(dialog).toBeHidden();
  }

  async reset(what: 'available' | 'assigned') {
    await this.page.getByRole('button', { name: 'Reset', exact: true }).click();
    await this.page.getByRole('menuitem', { name: `Reset ${what}` }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async rebudget() {
    await this.page.getByRole('button', { name: 'Re-budget' }).click();
    await this.page.getByRole('dialog').getByRole('button', { name: 'Re-budget' }).click();
  }

  async autoBudget() {
    await this.page.getByRole('button', { name: 'Auto budget' }).click();
  }

  activity(name: string): Locator {
    return this.page.getByRole('link', { name: `Activity in ${name}` });
  }

  async openActivity(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `What makes up activity in ${name}` }).click();
    return this.openPopover();
  }

  async nextMonth() {
    await this.page.getByRole('button', { name: 'Next month' }).click();
  }

  async previousMonth() {
    await this.page.getByRole('button', { name: 'Previous month' }).click();
  }
}
