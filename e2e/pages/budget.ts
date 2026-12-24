import { expect, type Locator } from '@playwright/test';
import { Component } from './component.ts';

/** The budget: Ready to Assign, and each category's assigned, activity and available for a month. */
export class BudgetPage extends Component {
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

  /** The first group shown. */
  get firstGroup(): Locator {
    return this.page.getByTestId(/^group-/).first();
  }

  /** A group's name, which expands or collapses it. */
  groupToggle(name: string): Locator {
    return this.page.getByTestId(`group-${name}`).getByRole('button', { name, exact: true });
  }

  /** Ticks a category, or all of a group, to total up. */
  async tick(name: string, { group = false } = {}) {
    await this.page.getByRole('checkbox', { name: group ? `Select all of ${name}` : `Select ${name}`, exact: true }).click();
  }

  /** Presses a category's or group's row in its corner, away from its controls. */
  async pressRow(row: Locator) {
    await row.click({ position: { x: 3, y: 3 } });
  }

  /** The totals of what's ticked. */
  get summary(): Locator {
    return this.page.getByRole('region', { name: 'Summary' });
  }

  get search(): Locator {
    return this.page.getByLabel('Search categories');
  }

  get uncategorisedLink(): Locator {
    return this.page.getByRole('link', { name: 'Categorise them' });
  }

  /** The names of a group's categories, in order. */
  categories(group: string) {
    return this.names(this.groupRows(group), 'category-');
  }

  /** The names of the groups, in order. */
  groups() {
    return this.names(this.page, 'group-');
  }

  /** A group's row, and those of its categories. */
  private groupRows(name: string): Locator {
    return this.page.locator('tbody', { has: this.page.getByTestId(`group-${name}`) });
  }

  async addGroup(name: string) {
    await this.page.getByRole('button', { name: 'Add group' }).click();
    await this.addNamed('New category group', name);
  }

  async addCategory(group: string, name: string) {
    await this.page.getByRole('button', { name: `Add a category to ${group}`, exact: true }).click();
    await this.addNamed(`New category in ${group}`, name);
  }

  private async addNamed(title: string, name: string) {
    const panel = this.dialog(title);
    await panel.getByLabel('Name').fill(name);
    await panel.getByRole('button', { name: 'Add' }).click();
    await expect(panel).toBeHidden();
  }

  /** Opens the panel for a category's or group's name, pot and so on. */
  async edit(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Edit ${name}`, exact: true }).click();
    return this.dialog(`Edit ${name}`);
  }

  async save(panel: Locator) {
    await panel.getByRole('button', { name: 'Save' }).click();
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

  /** Puts a hidden category back on the budget. */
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

  /** Drags a category by its handle onto another, as a mouse would. */
  async dragOnto(name: string, other: string) {
    const handle = this.handle(name);
    const [from, to] = await Promise.all([handle.boundingBox(), this.category(other).boundingBox()]);
    const x = from!.x + from!.width / 2;
    const y = from!.y + from!.height / 2;
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(x, y + 10, { steps: 2 });
    await this.page.mouse.move(x, to!.y + to!.height / 2, { steps: 15 });
    // It shows where it will land before it's let go.
    const target = this.page.locator('tbody', { has: this.category(other) });
    await expect(target.getByTestId(`category-${name}`)).toBeVisible();
    await this.page.mouse.up();
  }

  /** Opens the panel for moving money from a category, or covering its overspending. */
  async openMoveMoney(name: string): Promise<Locator> {
    await this.page.getByRole('button', { name: `Move money for ${name}` }).click();
    return this.moveMoneyPanel;
  }

  /** Moves money with the panel that's open: to another category, or from one to cover overspending. */
  async move(amount: string, other: { to: string } | { from: string }) {
    const panel = this.moveMoneyPanel;
    await panel.getByLabel('Amount to move').fill(amount);
    await panel.getByRole('button', { name: 'to' in other ? `Move it to ${other.to}` : `Take it from ${other.from}`, exact: true }).click();
    await expect(panel).toHaveCount(0);
  }

  async moveMoney(name: string, amount: string, other: { to: string } | { from: string }) {
    await this.openMoveMoney(name);
    await this.move(amount, other);
  }

  get moveMoneyPanel(): Locator {
    return this.page.getByRole('dialog', { name: /^(Move money from|Cover) / });
  }

  /** The bar for how far through funding a category's target is. */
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

  /**
   * Sets a category's target: monthly unless a kind is given. A custom
   * target takes an amount and a date it's due, and can be due just once.
   * Refilling counts what's left over towards the next one.
   */
  async setTarget(
    name: string,
    amount: string,
    { kind, due, once, refill }: { kind?: 'Weekly' | 'Custom'; due?: string; once?: boolean; refill?: boolean } = {},
  ) {
    const dialog = await this.openTarget(name);
    if (kind) await dialog.getByText(kind, { exact: true }).click();
    await dialog.getByLabel(kind === 'Custom' ? 'Amount' : 'I need').fill(amount);
    if (refill) await this.pick(dialog, 'Next month I want to', /^Refill up to/);
    if (due) await dialog.getByLabel('Due on').fill(due);
    if (once) await dialog.getByRole('switch', { name: 'Repeat' }).click();
    await dialog.getByRole('button', { name: 'Save target' }).click();
    await expect(dialog).toBeHidden();
  }

  /** Snoozes a category's target in the month shown, or wakes it. */
  async snoozeTarget(name: string, snoozed = true) {
    const dialog = await this.openTarget(name);
    await dialog.getByRole('button', { name: snoozed ? /^Snooze in/ : /^Stop snoozing in/ }).click();
    await expect(dialog).toBeHidden();
  }

  /** Goes back to the target from before the month shown changed it. */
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

  /** Puts money back in Ready to Assign: what's not yet spent, or everything assigned. */
  async reset(what: 'available' | 'assigned') {
    await this.page.getByRole('button', { name: 'Reset', exact: true }).click();
    await this.page.getByRole('menuitem', { name: `Reset ${what}` }).click();
    const dialog = this.page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reset', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  /** Resets what this month has available, then runs auto budget. */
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

  /** Opens the list of what a category's activity this month is made of, from the amount. */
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

/** Categories and their groups: adding, renaming, ordering, hiding and deleting, and choosing their pots. */
export class CategoriesPage extends Component {
  async goto() {
    await this.page.goto('/settings/categories');
  }

  group(name: string): Locator {
    return this.page.getByTestId(`group-${name}`);
  }

  category(name: string): Locator {
    return this.page.getByTestId(`category-${name}`);
  }

  /** The names of a group's categories, in order. */
  categories(group: string) {
    return this.names(this.group(group), 'category-');
  }

  /** The names of the groups, in order. */
  groups() {
    return this.names(this.page, 'group-');
  }

  /** A category's or group's name, which can be changed in place. */
  name(of: string): Locator {
    return this.page.getByLabel(`Name of ${of}`);
  }

  async rename(from: string, to: string) {
    await this.name(from).fill(to);
    await this.name(from).press('Enter');
  }

  async addGroup(name: string) {
    await this.addNamed('Category group', name);
  }

  async addCategory(group: string, name: string) {
    await this.addNamed(`Category in ${group}`, name);
  }

  private async addNamed(form: string, name: string) {
    const add = this.page.getByRole('form', { name: form, exact: true });
    await add.getByLabel(`${form} name`).fill(name);
    await add.getByRole('button', { name: 'Add' }).click();
  }

  async moveUp(name: string) {
    await this.dragUp(this.page, name);
  }

  /** Drags a category by its handle onto another group's first category, as a mouse would. */
  async moveToGroup(category: string, group: string) {
    const handle = this.handle(category);
    const target = this.group(group).locator('[data-testid^="category-"]').first();
    // The mouse can only reach what's on screen.
    await handle.scrollIntoViewIfNeeded();
    const [from, to] = await Promise.all([handle.boundingBox(), target.boundingBox()]);
    const x = from!.x + from!.width / 2;
    const y = from!.y + from!.height / 2;
    await this.page.mouse.move(x, y);
    await this.page.mouse.down();
    await this.page.mouse.move(x, y + 10, { steps: 2 });
    await this.page.mouse.move(x, to!.y + to!.height / 2, { steps: 15 });
    await this.page.mouse.up();
    await expect(this.group(group).getByTestId(`category-${category}`)).toBeVisible();
  }

  hidden(name: string): Locator {
    return this.page.getByLabel(`Hide ${name}`);
  }

  /** Deletes a category, moving what it has to another. */
  async deleteCategory(name: string, moveTo: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    const popover = this.popover(`Delete ${name}?`);
    await popover.getByLabel('Move its transactions and money to').click();
    await this.option(moveTo).click();
    await popover.getByRole('button', { name: 'Delete' }).click();
  }

  /** Deletes a group, moving what its categories have to another when it has any. */
  async deleteGroup(name: string, categories = 0, moveTo?: string) {
    await this.page.getByRole('button', { name: `Delete ${name}` }).click();
    const popover = this.popover(`Delete ${name} and its ${categories} categories?`);
    if (moveTo) await this.pick(popover, 'Move its transactions and money to', moveTo);
    await popover.getByRole('button', { name: 'Delete' }).click();
  }

  async keepInPot(group: string, pot: string) {
    await this.pick(this.group(group), `Pot for ${group}`, pot);
  }
}
