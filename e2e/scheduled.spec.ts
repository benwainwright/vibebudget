import { expect, test } from '@playwright/test';
import { asPicked } from './days.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, TODAY } from './support.ts';

test.describe.configure({ mode: 'serial' });

const days = (count: number) => new Date(Date.parse(TODAY) + count * 86_400_000).toISOString().slice(0, 10);
const monthsAgo = (count: number) => {
  const date = new Date(Date.parse(days(-2)));
  date.setUTCMonth(date.getUTCMonth() - count);
  return date.toISOString().slice(0, 10);
};

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id } = await api.account({ name: 'Current', startingBalance: 500 });
  await api.categories({ Bills: ['Subscriptions', 'Loans'] });
  for (const count of [2, 1, 0]) {
    await api.transaction({ accountId: id, payee: 'Netflix', amount: -10.99, fields: { date: monthsAgo(count) } });
    await api.transaction({ accountId: id, payee: 'Spotify', amount: -11.99, fields: { date: monthsAgo(count) } });
  }
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api };
});

test('dismisses a payment the home page suggests scheduling', async () => {
  const { app } = prepared();
  const { home } = app;
  await expect(home.suggestion('Spotify')).toContainText('3 payments since');
  await home.dismissSuggestion('Spotify');
  await expect(home.suggestion('Spotify')).toHaveCount(0);
});

test('schedules a payment found in past transactions', async () => {
  const { app } = prepared();
  const { scheduled, shell } = app;
  await shell.goToSetting('Scheduled payments');
  const form = await scheduled.scheduleFound('Netflix');
  await expect(form.name).toHaveValue('Netflix');
  await expect(form.amount).toHaveValue('10.99');
  await form.setCategory('Subscriptions');
  await form.save();
  await app.page.keyboard.press('Escape');
  await expect(scheduled.schedule('Netflix')).toContainText('3 matches');
  await expect(scheduled.schedule('Netflix')).toContainText('Subscriptions');
});

test('adds a schedule that ends, due in a few days', async () => {
  const { app } = prepared();
  const { scheduled } = app;
  const form = await scheduled.add();
  await form.name.fill('Car loan');
  await form.date.fill(days(3));
  await form.amount.fill('150');
  await form.query.fill(`payee ~ "car finance" and date <= ${days(3 + 31 * 5)}`);
  await form.query.press('Escape');
  await form.setCategory('Loans');
  await form.save();
  await expect(scheduled.schedule('Car loan')).toContainText('Not seen yet');
  await expect(scheduled.schedule('Car loan')).toContainText('-£150.00');
});

test('edits a schedule, and reorders the list', async () => {
  const { app } = prepared();
  const { scheduled } = app;
  const form = await scheduled.edit('Car loan');
  await form.amount.fill('175');
  await form.save();
  await expect(scheduled.schedule('Car loan')).toContainText('-£175.00');

  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Netflix', 'Car loan']);
  await scheduled.moveUp('Car loan');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Car loan', 'Netflix']);
});

test('keeps each schedule’s menu in view, however long its query', async () => {
  const { app } = prepared();
  const { page, scheduled } = app;
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1024, height: size.height });
  await scheduled.openMore('Car loan');
  await expect(page.getByRole('menuitem', { name: 'Delete' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await page.setViewportSize(size);
});

test('repeats a schedule every four weeks', async () => {
  const { app } = prepared();
  const { scheduled } = app;
  const form = await scheduled.edit('Netflix');
  await form.date.fill(days(-2));
  await form.repeatEvery('4', 'Weeks');
  await expect(form.next).toHaveValue(asPicked(days(26)));
  await form.save();
  await expect(scheduled.schedule('Netflix')).toContainText('Every 4 weeks');
  await app.page.reload();
  await expect(scheduled.schedule('Netflix')).toContainText('Every 4 weeks');
});

test('shows what’s coming up this week, and what’s overdue, on the home page', async () => {
  const { app, api } = prepared();
  const { home, scheduled, shell } = app;
  await api.schedule({
    name: 'Window cleaner',
    amount: -2000,
    anchorDate: days(-3),
    query: 'payee ~ window',
  });
  await shell.go('Home');
  await expect(home.upcoming).toContainText('Car loan');
  await expect(home.upcoming).toContainText('-£175.00');
  await expect(home.upcoming).toContainText('Window cleaner');
  await expect(home.upcoming.getByText('Overdue')).toBeVisible();
  await scheduled.goto();
  await expect(scheduled.schedule('Window cleaner').getByText('Overdue')).toBeVisible();
});

test('sorts the schedules by any column', async () => {
  const { app } = prepared();
  const { scheduled } = app;
  await scheduled.sortBy('Scheduled payment');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Car loan', 'Netflix', 'Window cleaner']);
  await scheduled.sortBy('Scheduled payment');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Window cleaner', 'Netflix', 'Car loan']);
  await expect(scheduled.handle('Netflix')).toBeDisabled();
  await scheduled.sortBy('Scheduled payment');
  await expect(scheduled.handle('Netflix')).toBeEnabled();
});

test('opens a schedule from a transaction it matched', async () => {
  const { app } = prepared();
  const { transactions, scheduled } = app;
  await transactions.goto();
  await transactions.transaction('Netflix').first().locator('[data-tip="Edit this scheduled payment"]').click();
  await expect(scheduled.form('Edit Netflix').name).toHaveValue('Netflix');
  await scheduled.form('Edit Netflix').dialog.getByRole('button', { name: 'Close' }).click();
});

test('cancels a schedule, which then only shows with the inactive ones', async () => {
  const { app } = prepared();
  const { scheduled } = app;
  await scheduled.cancel('Window cleaner');
  await expect(scheduled.schedule('Window cleaner')).toHaveCount(0);
  await scheduled.toggleInactive();
  await expect(scheduled.schedule('Window cleaner')).toBeVisible();
  await scheduled.toggleInactive();
});

test('deletes a schedule', async () => {
  const { app } = prepared();
  await app.scheduled.delete('Car loan');
  await expect(app.scheduled.schedule('Car loan')).toHaveCount(0);
});

test('matches an overdue payment to the transaction that paid it, and dismisses another', async () => {
  const { app, api } = prepared();
  const { home } = app;
  const [account] = await api.call<{ id: string }[]>({ method: 'GET', path: '/accounts' });
  await api.schedule({ name: 'Boiler cover', amount: -1800, anchorDate: days(-4), query: 'payee = boiler' });
  await api.schedule({ name: 'Magazine', amount: -600, anchorDate: days(-3), query: 'payee = magazine' });
  await api.transaction({ accountId: account!.id, payee: 'BC Services', amount: -18.5, fields: { date: days(-2) } });
  await home.goto();
  await home.openOverdue('Boiler cover');
  await home.matchOverdue('Boiler cover', 'BC Services');
  await expect(home.upcoming).not.toContainText('Boiler cover');
  await home.openOverdue('Magazine');
  await home.dismissOverdue('Magazine');
  await expect(home.upcoming.getByText('Magazine')).toHaveCount(0);
});

test('undoes the dismissal of an overdue payment', async () => {
  const { app } = prepared();
  const { home, scheduled } = app;
  await scheduled.goto();
  await expect(scheduled.schedule('Boiler cover')).toContainText('1 match');
  await expect(scheduled.schedule('Magazine')).toContainText('dismissed');
  await scheduled.schedule('Magazine').getByRole('button', { name: 'Undo for Magazine' }).click();
  await expect(scheduled.schedule('Magazine')).not.toContainText('dismissed');
  await home.goto();
  await expect(home.upcoming).toContainText('Magazine');
  await expect(home.upcoming).not.toContainText('Boiler cover');
});

test('changes the date and split of one payment coming up, and puts it back', async () => {
  const { app, api } = prepared();
  const { home, scheduled } = app;
  await api.schedule({ name: 'Salary', amount: 300_000, anchorDate: days(5), categoryId: 'income', isSalary: true, query: 'payee = acme' });
  await home.goto();
  await home.changeUpcoming('Salary', { date: days(1), onTop: '1400', category: 'Subscriptions' });
  await expect(home.upcoming).toContainText('£4,400.00');
  await expect(home.upcoming).toContainText('£3,000.00 to Ready to Assign, £1,400.00 to Subscriptions');

  await scheduled.goto();
  const row = scheduled.schedule('Salary');
  await expect(row).toContainText('£1,400.00 to Subscriptions');
  await scheduled.chooseMore('Salary', /^Change the payment due/);
  await app.page.getByRole('button', { name: 'Put back as scheduled' }).click();
  await expect(row).not.toContainText('Just this once');
});

test('changes a payment months ahead, from the page of everything coming up', async () => {
  const { app, api } = prepared();
  const { home, comingUp } = app;
  const { categories } = await api.call<{ categories: { id: string; name: string }[] }>({ method: 'GET', path: '/categories' });
  const categoryId = categories.find((category) => category.name === 'Subscriptions')!.id;
  await api.schedule({
    name: 'Insurance',
    amount: -42_000,
    anchorDate: days(100),
    frequency: 'once',
    categoryId,
    query: 'payee = insurer',
  });
  await home.goto();
  await home.viewAllUpcoming();
  await expect(comingUp.heading).toBeVisible();
  await expect(comingUp.upcoming.getByText('Salary').first()).toBeVisible();
  await expect(app.page.getByText('Insurance')).toHaveCount(0);
  await comingUp.show('Next 6 months');
  await expect(app.page.getByText('Insurance')).toBeVisible();

  await comingUp.between(days(95), days(105));
  await expect(comingUp.upcoming).toContainText('-£420.00');
  await comingUp.changeUpcoming('Insurance', { date: days(98), onTop: '30', category: 'Loans' });
  await expect(comingUp.upcoming).toContainText('-£450.00');
  await app.reload();
  await expect(comingUp.upcoming).toContainText('Just this once');
  await expect(comingUp.upcoming).toContainText('£30.00 to Loans');
});

test('points out bills that went up, and updates or dismisses them', async () => {
  const { app, api } = prepared();
  const { home, scheduled } = app;
  const [account] = await api.call<{ id: string }[]>({ method: 'GET', path: '/accounts' });
  for (const [payee, before, after] of [
    ['Gym', 20, 24],
    ['Broadband', 30, 31.5],
  ] as const) {
    for (const [count, price] of [before, before, after].entries()) {
      await api.transaction({ accountId: account!.id, payee, amount: -price, fields: { date: monthsAgo(2 - count) } });
    }
    await api.schedule({
      name: payee,
      amount: -before * 100,
      anchorDate: monthsAgo(2),
      query: `payee = "${payee}" and amount >= ${(before * 0.9).toFixed(2)} and amount <= ${(before * 1.1).toFixed(2)}`,
    });
  }
  await home.goto();
  await expect(home.priceRise('Gym')).toContainText('Gym went from £20.00 to £24.00');
  await expect(home.priceRise('Gym')).toContainText('£48.00 more a year');
  await home.dismissPrice('Broadband');
  await expect(home.priceRise('Broadband')).toHaveCount(0);
  await home.updatePrice('Gym');
  await expect(app.page.getByText('Gym is now £24.00')).toBeVisible();
  await expect(home.priceRise('Gym')).toHaveCount(0);

  await scheduled.goto();
  await expect(scheduled.schedule('Gym')).toContainText('-£24.00');
  await expect(scheduled.schedule('Gym')).toContainText('3 matches');
  await expect(scheduled.schedule('Broadband')).toContainText('-£30.00');
  await home.goto();
  await expect(home.upcoming).toBeVisible();
  await expect(home.priceRise('Broadband')).toHaveCount(0);
});
