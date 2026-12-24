import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// The budget page's tools: moving money, covering overspending, targets of
// each kind, putting money back in Ready to Assign, and re-budgeting.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 1000);
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries', 'Fun'] });
  await api.assign(ids.Rent as string, 500);
  await api.assign(ids.Groceries as string, 200);
  await api.transaction(id, 'Big shop', -250, { categoryId: ids.Groceries });
  app = await App.signedIn(browser, api);
  await app.budget.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('moves money from one category to another', async () => {
  const { budget } = app;
  await expect(budget.readyToAssign).toContainText('£300.00');
  await expect(budget.available('Groceries')).toHaveText('-£50.00');
  await expect(app.page.getByText('You’ve overspent by £50.00 this month.')).toBeVisible();
  await budget.moveMoney('Rent', '100', { to: 'Fun' });
  await expect(budget.available('Rent')).toHaveText('£400.00');
  await expect(budget.available('Fun')).toHaveText('£100.00');
});

test('covers an overspent category from another', async () => {
  const { budget } = app;
  await expect(await budget.openMoveMoney('Groceries')).toContainText('Groceries has spent £50.00 more than it had.');
  await budget.move('50', { from: 'Fun' });
  await expect(budget.available('Groceries')).toHaveText('£0.00');
  await expect(budget.available('Fun')).toHaveText('£50.00');
  await expect(budget.readyToAssign).toContainText('£300.00');
  await expect(app.page.getByText('You’ve overspent by')).toHaveCount(0);
});

test('lists the changes made to the budget in the history', async () => {
  const { budget, page } = app;
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'History' }).click();
  const moves = page.getByRole('main').getByRole('listitem');
  await expect(moves.nth(0)).toContainText('Moved £50.00 from Fun to Groceries');
  await expect(moves.nth(1)).toContainText('Moved £100.00 from Rent to Fun');
  await expect(moves.nth(2)).toContainText('Moved £200.00 from Ready to Assign to Groceries');
  await budget.goto();
  await expect(budget.readyToAssign).toContainText('£300.00');
});

test('sets a weekly target, then removes it', async () => {
  const { budget } = app;
  await budget.setTarget('Fun', '20', { kind: 'Weekly' });
  await expect(budget.category('Fun')).toContainText('Target £20.00 every Saturday');
  await budget.deleteTarget('Fun');
  await expect(budget.category('Fun')).not.toContainText('Target £20.00');
});

test('sets a target for a date, saving up for it', async () => {
  const due = new Date();
  due.setUTCMonth(due.getUTCMonth() + 3);
  await app.budget.setTarget('Rent', '1200', { kind: 'Custom', due: due.toISOString().slice(0, 10), once: true });
  await expect(app.budget.category('Rent')).toContainText('£1,200.00');
  // The bar shows the whole £1,200, found over this month and the three after: a mark between each.
  await expect(app.budget.targetProgress('Rent').getByTestId('target-step')).toHaveCount(3);
  await expect(app.budget.targetProgress('Rent')).toHaveAttribute('aria-valuetext', /^£400\.00 of £1,200\.00 found\./);
});

test('snoozes a target for one month, leaving the later ones to make it up', async () => {
  const { budget } = app;
  await budget.nextMonth();
  await expect(budget.category('Rent')).toContainText('£266.67 to add this month');
  await budget.snoozeTarget('Rent');
  await expect(budget.category('Rent')).toContainText('snoozed this month');
  // £800 left over two months, not three.
  await budget.nextMonth();
  await expect(budget.category('Rent')).toContainText('£400.00 to add this month');
  await budget.previousMonth();
  await budget.snoozeTarget('Rent', false);
  await expect(budget.category('Rent')).toContainText('£266.67 to add this month');
  await budget.previousMonth();
});

test('changes a target from a later month, then resets it to what it was', async () => {
  const { budget } = app;
  await budget.setTarget('Fun', '20');
  await budget.nextMonth();
  const dialog = await budget.openTarget('Fun');
  await expect(dialog.getByRole('button', { name: 'Reset to earlier target' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await budget.setTarget('Fun', '35');
  await expect(budget.category('Fun')).toContainText('Target £35.00');
  await budget.resetTarget('Fun');
  await expect(budget.category('Fun')).toContainText('Target £20.00');
  await budget.previousMonth();
  await budget.deleteTarget('Fun');
});

test('refills a target up to its amount, asking for all of it again next month', async () => {
  const { budget } = app;
  await budget.setTarget('Fun', '80', { refill: true });
  // £50 there already.
  await expect(budget.category('Fun')).toContainText('£30.00 to go');
  await budget.assign('Fun', '80');
  await expect(budget.category('Fun')).not.toContainText('to go');
  await budget.nextMonth();
  await expect(budget.category('Fun')).toContainText('£80.00 to go');
  await budget.previousMonth();
  await budget.assign('Fun', '50');
  await budget.deleteTarget('Fun');
});

test('saves up for a target due once a year, asking when it’s due first', async () => {
  const { budget } = app;
  const due = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 4, 15)).toISOString().slice(0, 10);
  const dialog = await budget.openTarget('Fun');
  await dialog.getByText('Yearly', { exact: true }).click();
  await dialog.getByLabel('I need').fill('300');
  await dialog.getByRole('button', { name: 'Save target' }).click();
  await expect(dialog).toContainText('Choose when it’s due');
  await dialog.getByLabel('By').fill(due);
  await dialog.getByRole('button', { name: 'Save target' }).click();
  await expect(dialog).toBeHidden();
  await expect(budget.category('Fun')).toContainText('each year');
  // £50 of the £300 is there, and the rest is found over this month and the four after.
  await expect(budget.category('Fun')).toContainText('£10.00 to add this month');
  await budget.deleteTarget('Fun');
});

test('puts unspent money back in Ready to Assign', async () => {
  const { budget } = app;
  await budget.reset('available');
  await expect(budget.available('Rent')).toHaveText('£0.00');
  await expect(budget.available('Fun')).toHaveText('£0.00');
  // What was spent stays assigned: Groceries keeps the £250 it spent.
  await expect(budget.assigned('Groceries')).toHaveValue('250.00');
  await expect(budget.readyToAssign).toContainText('£750.00');
});

test('puts everything assigned back in Ready to Assign', async () => {
  const { budget } = app;
  await budget.reset('assigned');
  for (const name of ['Rent', 'Groceries', 'Fun']) await expect(budget.assigned(name)).toHaveValue('0.00');
  await expect(budget.available('Groceries')).toHaveText('-£250.00');
  await expect(budget.readyToAssign).toContainText('£1,000.00');
});

test('re-budgets, sharing the money out again with auto budget', async () => {
  const { budget } = app;
  await budget.rebudget();
  await expect(app.page.getByText(/^Auto budget assigned £/)).toBeVisible();
  // Rent's target is funded again.
  await expect(budget.assigned('Rent')).not.toHaveValue('0.00');
});

test('collapses a group, and finds categories inside it by searching', async () => {
  const { budget, page } = app;
  await budget.groupToggle('Everyday').click();
  await expect(budget.category('Groceries')).toHaveCount(0);
  await page.reload();
  await expect(budget.category('Rent')).toBeVisible();
  await expect(budget.category('Groceries')).toHaveCount(0);
  await budget.search.fill('groc');
  await expect(budget.category('Groceries')).toBeVisible();
  await expect(budget.category('Fun')).toHaveCount(0);
  await expect(budget.category('Rent')).toHaveCount(0);
  await budget.search.fill('');
  await budget.groupToggle('Everyday').click();
  await expect(budget.category('Fun')).toBeVisible();
});

test('totals up the categories ticked, and keeps them from month to month', async () => {
  const { budget } = app;
  await budget.tick('Rent');
  await budget.tick('Everyday', { group: true });
  await expect(budget.summary).toContainText('3 categories');
  await expect(budget.summary).toContainText(/Activity\s*-£250\.00/);
  await budget.nextMonth();
  await expect(budget.summary).toContainText('3 categories');
  await expect(budget.summary).toContainText(/Activity\s*£0\.00/);
  await budget.previousMonth();
  await budget.summary.getByRole('button', { name: 'Clear selection' }).click();
  await expect(budget.summary).toHaveCount(0);
});

test('ticks a category or group by pressing its row, but not by pressing its controls', async () => {
  const { budget, page } = app;
  await budget.pressRow(budget.category('Rent'));
  await expect(budget.summary).toContainText('Rent');
  await budget.pressRow(budget.firstGroup);
  await expect(budget.summary).toHaveCount(0);

  // Dragging over an amount to select it, letting go outside its field.
  const field = (await budget.assigned('Rent').boundingBox())!;
  const row = (await budget.category('Rent').boundingBox())!;
  await page.mouse.move(field.x + field.width - 4, field.y + field.height / 2);
  await page.mouse.down();
  await page.mouse.move(field.x + 10, row.y + row.height - 3, { steps: 4 });
  await page.mouse.up();
  await expect(budget.summary).toHaveCount(0);

  await budget.openTarget('Rent');
  await page.keyboard.press('Escape');
  await expect(budget.targetDialog('Rent')).toBeHidden();
  await expect(budget.summary).toHaveCount(0);
  // Straight from typing an amount.
  await budget.assigned('Rent').click();
  await budget.pressRow(budget.category('Rent'));
  await expect(budget.summary).toContainText('Rent');
  await page.screenshot({ path: 'test-results/budget-row-ticked.png' });
  await budget.summary.getByRole('button', { name: 'Clear selection' }).click();
});

test('lists what a category’s activity is made of, from its amount', async () => {
  const { budget, page } = app;
  const activity = await budget.openActivity('Groceries');
  await expect(activity).toContainText('Big shop');
  await expect(activity).toContainText('-£250.00');
  await page.keyboard.press('Escape');
  await expect(activity).toHaveCount(0);
});

test('opens the month’s transactions in a category', async () => {
  await app.budget.activity('Groceries').click();
  await expect(app.page).toHaveURL(/\/transactions\?q=category/);
  await expect(app.transactions.transaction('Big shop')).toBeVisible();
});

test('steps between months, and opens one from its address', async () => {
  const { budget, shell } = app;
  await budget.goto('2025-01');
  await expect(shell.heading('January 2025')).toBeVisible();
  await budget.nextMonth();
  await expect(app.page).toHaveURL(/\/budget\/2025-02$/);
  await expect(shell.heading('February 2025')).toBeVisible();
});
