import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id } = await api.account({ name: 'Current', startingBalance: 1000 });
  const ids = await api.categories({ Bills: ['Rent'], Everyday: ['Groceries', 'Fun'] });
  await api.assign({ categoryId: ids['Rent'] as string, amount: 500 });
  await api.assign({ categoryId: ids['Groceries'] as string, amount: 200 });
  await api.transaction({ accountId: id, payee: 'Big shop', amount: -250, fields: { categoryId: ids['Groceries'] } });
  const app = await signedIn({ browser, api });
  await app.budget.goto();
  return { app, api };
});

test('moves money from one category to another', async () => {
  const { app } = prepared();
  const { budget } = app;
  await expect(budget.readyToAssign).toContainText('£300.00');
  await expect(budget.available('Groceries')).toHaveText('-£50.00');
  await expect(app.page.getByText('£50.00 overspent', { exact: true })).toBeVisible();
  await budget.moveMoney({ name: 'Rent', amount: '100', other: { to: 'Fun' } });
  await expect(budget.available('Rent')).toHaveText('£400.00');
  await expect(budget.available('Fun')).toHaveText('£100.00');
});

test('covers an overspent category from another', async () => {
  const { app } = prepared();
  const { budget } = app;
  await expect(await budget.openMoveMoney('Groceries')).toContainText('Groceries has spent £50.00 more than it had.');
  await budget.move('50', { from: 'Fun' });
  await expect(budget.available('Groceries')).toHaveText('£0.00');
  await expect(budget.available('Fun')).toHaveText('£50.00');
  await expect(budget.readyToAssign).toContainText('£300.00');
  await expect(app.page.getByTestId('budget-warnings').getByText('overspent')).toHaveCount(0);
});

test('lists the changes made to the budget in the history', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'History' }).click();
  const moves = page.getByRole('main').getByRole('listitem');
  await expect(moves.nth(0)).toContainText('Moved £50.00 from Fun to Groceries');
  await expect(moves.nth(1)).toContainText('Moved £100.00 from Rent to Fun');
  await expect(moves.nth(2)).toContainText('Moved £200.00 from Ready to Assign to Groceries');
  await budget.goto();
  await expect(budget.readyToAssign).toContainText('£300.00');
});

test('takes back money just moved, from the notice', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.moveMoney({ name: 'Rent', amount: '30', other: { to: 'Fun' } });
  await expect(budget.available('Fun')).toHaveText('£80.00');
  await budget.undo('Moved £30.00 from Rent to Fun');
  await expect(budget.available('Fun')).toHaveText('£50.00');
  await expect(budget.available('Rent')).toHaveText('£400.00');
  await app.reload();
  await expect(budget.available('Fun')).toHaveText('£50.00');
});

test('keeps the page and what’s typed when the server fails after it has loaded', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  const { promise: isTyped, resolve: letFail } = Promise.withResolvers<undefined>();
  await page.route('**/api/budget/*', async (route) => {
    await isTyped;
    await route.fulfill({ status: 500, json: { error: 'The server is having a rest' } });
  });
  await budget.assign('Fun', '51');
  const panel = await budget.openMoveMoney('Rent');
  const amount = panel.getByLabel('Amount to move');
  await amount.fill('12.3');
  const failed = page.waitForResponse((response) => response.status() === 500);
  letFail(undefined);
  await failed;
  await amount.press('End');
  await amount.pressSequentially('4');
  await expect(amount).toHaveValue('12.34');
  await expect(budget.category('Rent')).toBeVisible();
  await expect(page.getByText(/^Couldn’t load/)).toHaveCount(0);
  await page.unroute('**/api/budget/*');
  await budget.goto();
  await expect(budget.available('Fun')).toHaveText('£51.00');
  await budget.assign('Fun', '50');
  await expect(budget.available('Fun')).toHaveText('£50.00');
});

test('sets a weekly target, then removes it', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.setTarget({ name: 'Fun', amount: '20', kind: 'Weekly' });
  await expect(budget.targetTip('Fun', 'Target £20.00 every Saturday')).toBeVisible();
  await budget.deleteTarget('Fun');
  await expect(budget.category('Fun')).toContainText('Add target');
});

test('doesn’t ask a target for money moved out of it, until told to', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.setTarget({ name: 'Fun', amount: '50' });
  await budget.moveMoney({ name: 'Fun', amount: '20', other: { to: 'Rent' } });
  await expect(budget.category('Fun')).toContainText('£20 given up');
  await expect(budget.category('Fun')).not.toContainText('to go');
  await budget.askAgain('Fun');
  await expect(budget.category('Fun')).toContainText('£20 to go');
  await budget.moveMoney({ name: 'Rent', amount: '20', other: { to: 'Fun' } });
  await expect(budget.category('Fun')).not.toContainText('to go');
  await budget.deleteTarget('Fun');
});

test('sets a target for a date, saving up for it', async () => {
  const { app } = prepared();
  const due = new Date();
  due.setUTCMonth(due.getUTCMonth() + 3);
  await app.budget.setTarget({ name: 'Rent', amount: '1200', kind: 'Custom', due: due.toISOString().slice(0, 10), once: true });
  await expect(app.budget.category('Rent')).toContainText('£1,200 by');
  await expect(app.budget.targetProgress('Rent').getByTestId('target-step')).toHaveCount(3);
  await expect(app.budget.targetProgress('Rent')).toHaveAttribute('aria-valuetext', /^£400\.00 of £1,200\.00 found\./);
});

test('snoozes a target for one month, leaving the later ones to make it up', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.nextMonth();
  await expect(budget.targetTip('Rent', '£266.67 to add this month')).toBeVisible();
  await budget.snoozeTarget('Rent');
  await expect(budget.targetTip('Rent', 'snoozed this month')).toBeVisible();
  await budget.nextMonth();
  await expect(budget.targetTip('Rent', '£400.00 to add this month')).toBeVisible();
  await budget.previousMonth();
  await budget.snoozeTarget('Rent', false);
  await expect(budget.targetTip('Rent', '£266.67 to add this month')).toBeVisible();
  await budget.previousMonth();
});

test('changes a target from a later month, then resets it to what it was', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.setTarget({ name: 'Fun', amount: '20' });
  await budget.nextMonth();
  const dialog = await budget.openTarget('Fun');
  await expect(dialog.getByRole('button', { name: 'Reset to earlier target' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await budget.setTarget({ name: 'Fun', amount: '35' });
  await expect(budget.targetTip('Fun', 'Target £35.00')).toBeVisible();
  await budget.resetTarget('Fun');
  await expect(budget.targetTip('Fun', 'Target £20.00')).toBeVisible();
  await budget.previousMonth();
  await budget.deleteTarget('Fun');
});

test('refills a target up to its amount, asking for all of it again next month', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.setTarget({ name: 'Fun', amount: '80', refill: true });
  await expect(budget.category('Fun')).toContainText('£30 to go');
  await budget.assign('Fun', '80');
  await expect(budget.category('Fun')).not.toContainText('to go');
  await budget.nextMonth();
  await expect(budget.category('Fun')).toContainText('£80 to go');
  await budget.previousMonth();
  await budget.assign('Fun', '50');
  await budget.deleteTarget('Fun');
});

test('saves up for a target due once a year, asking when it’s due first', async () => {
  const { app } = prepared();
  const { budget } = app;
  const due = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 4, 15)).toISOString().slice(0, 10);
  const dialog = await budget.openTarget('Fun');
  await dialog.getByText('Yearly', { exact: true }).click();
  await dialog.getByLabel('I need').fill('300');
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(dialog).toContainText('Choose a date');
  await dialog.getByLabel('By').fill(due);
  await dialog.getByRole('button', { name: 'Add' }).click();
  await expect(dialog).toBeHidden();
  await expect(budget.targetTip('Fun', 'each year')).toBeVisible();
  await expect(budget.targetTip('Fun', '£10.00 to add this month')).toBeVisible();
  await budget.deleteTarget('Fun');
});

test('puts unspent money back in Ready to Assign', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.reset('available');
  await expect(budget.available('Rent')).toHaveText('£0.00');
  await expect(budget.available('Fun')).toHaveText('£0.00');
  await expect(budget.assigned('Groceries')).toHaveValue('250.00');
  await expect(budget.readyToAssign).toContainText('£750.00');
});

test('resets only the ticked categories', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.assign('Rent', '500');
  await budget.assign('Fun', '40');
  await budget.tick('Rent');
  await budget.resetTicked('available');
  await expect(budget.available('Rent')).toHaveText('£0.00');
  await expect(budget.available('Fun')).toHaveText('£40.00');
  await budget.tick('Rent');
  await budget.tick('Fun');
  await expect(budget.summary).toContainText(/Overfunded\s*£40\.00/);
  await budget.resetTicked('overfunded');
  await expect(budget.summary).toContainText(/Overfunded\s*£0\.00/);
});

test('puts everything assigned back in Ready to Assign', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.reset('assigned');
  for (const name of ['Rent', 'Groceries', 'Fun']) {
    await expect(budget.assigned(name)).toHaveValue('0.00');
  }
  await expect(budget.available('Groceries')).toHaveText('-£250.00');
  await expect(budget.readyToAssign).toContainText('£1,000.00');
});

test('re-budgets, taking back later months’ money and sharing it out again with auto budget', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.nextMonth();
  await budget.assign('Fun', '30');
  await expect(budget.assigned('Fun')).toHaveValue('30.00');
  await budget.rebudget();
  await expect(app.page.getByText(/^Auto budget assigned £/)).toBeVisible();
  await expect(budget.assigned('Fun')).toHaveValue('0.00');
  await budget.previousMonth();
  await expect(budget.assigned('Rent')).not.toHaveValue('0.00');
});

test('collapses a group, and finds categories inside it by searching', async () => {
  const { app } = prepared();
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

test('shows only the funded categories, until told to show them all', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  await expect(budget.available('Fun')).toHaveText('£0.00');
  await expect(budget.available('Rent')).not.toHaveText('£0.00');
  await budget.fundedOnly.click();
  await expect(budget.category('Fun')).toHaveCount(0);
  await expect(budget.category('Rent')).toBeVisible();
  await page.reload();
  await expect(budget.category('Rent')).toBeVisible();
  await expect(budget.category('Fun')).toHaveCount(0);
  await budget.fundedOnly.click();
  await expect(budget.category('Fun')).toBeVisible();
});

test('totals up the categories ticked, and keeps them from month to month', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.tick('Rent');
  await budget.tick('Everyday', { group: true });
  await expect(budget.summary).toContainText('3 chosen');
  await expect(budget.summary).toContainText(/Activity\s*-£250\.00/);
  await budget.nextMonth();
  await expect(budget.summary).toContainText('3 chosen');
  await expect(budget.summary).toContainText(/Activity\s*–/);
  await budget.previousMonth();
  await budget.summary.getByRole('button', { name: 'Clear selection' }).click();
  await expect(budget.summary).toHaveCount(0);
});

test('ticks a category or group by pressing its row, but not by pressing its controls', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  await budget.pressRow(budget.category('Rent'));
  await expect(budget.summary).toContainText('1 chosen');
  await budget.pressRow(budget.firstGroup);
  await expect(budget.summary).toHaveCount(0);

  await budget.dragOutOfAssigned('Rent');
  await expect(budget.summary).toHaveCount(0);

  await budget.openTarget('Rent');
  await page.keyboard.press('Escape');
  await expect(budget.targetDialog('Rent')).toBeHidden();
  await expect(budget.summary).toHaveCount(0);
  await budget.assigned('Rent').click();
  await budget.pressRow(budget.category('Rent'));
  await expect(budget.summary).toContainText('1 chosen');
  await page.screenshot({ path: 'test-results/budget-row-ticked.png' });
  await budget.summary.getByRole('button', { name: 'Clear selection' }).click();
});

test('lists what a category’s activity is made of, from its amount', async () => {
  const { app } = prepared();
  const { budget, page } = app;
  const activity = await budget.openActivity('Groceries');
  await expect(activity).toContainText('Big shop');
  await expect(activity).toContainText('-£250.00');
  await page.keyboard.press('Escape');
  await expect(activity).toHaveCount(0);
});

test('opens the month’s transactions in a category', async () => {
  const { app } = prepared();
  await app.budget.activity('Groceries').click();
  await expect(app.page).toHaveURL(/\/transactions\?q=category/);
  await expect(app.transactions.transaction('Big shop')).toBeVisible();
});

test('steps between months, and opens one from its address', async () => {
  const { app } = prepared();
  const { budget, shell } = app;
  await budget.goto('2025-01');
  await expect(shell.heading('January 2025')).toBeVisible();
  await budget.nextMonth();
  await expect(app.page).toHaveURL(/\/budget\/2025-02$/);
  await expect(shell.heading('February 2025')).toBeVisible();
});
