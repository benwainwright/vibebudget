import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api, TODAY } from './support.ts';

// Scheduled transactions: finding them in past payments, adding one with an
// end date, editing, reordering and deleting, and seeing what's coming up
// or overdue on the home page.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;

/** A date some days from today. */
const days = (count: number) => new Date(Date.parse(TODAY) + count * 86_400_000).toISOString().slice(0, 10);
/** The same day some months back, two days ago. */
const monthsAgo = (count: number) => {
  const date = new Date(Date.parse(days(-2)));
  date.setUTCMonth(date.getUTCMonth() - count);
  return date.toISOString().slice(0, 10);
};

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  const { id } = await api.account('Current', 500);
  await api.categories({ Bills: ['Subscriptions', 'Loans'] });
  for (const count of [2, 1, 0]) {
    await api.transaction(id, 'Netflix', -10.99, { date: monthsAgo(count) });
    await api.transaction(id, 'Spotify', -11.99, { date: monthsAgo(count) });
  }
  app = await App.signedIn(browser, api);
  await app.home.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('dismisses a payment the home page suggests scheduling', async () => {
  const { home } = app;
  await expect(home.suggestion('Spotify')).toContainText('3 payments since');
  await home.dismissSuggestion('Spotify');
  await expect(home.suggestion('Spotify')).toHaveCount(0);
});

test('schedules a payment found in past transactions', async () => {
  const { scheduled, shell } = app;
  await shell.goToSetting('Scheduled');
  const form = await scheduled.scheduleFound('Netflix');
  await expect(form.name).toHaveValue('Netflix');
  await expect(form.amount).toHaveValue('10.99');
  await form.setCategory('Subscriptions');
  await form.save();
  // The list of possible schedules is still open behind it.
  await app.page.keyboard.press('Escape');
  await expect(scheduled.schedule('Netflix')).toContainText('3 matches');
  await expect(scheduled.schedule('Netflix')).toContainText('Subscriptions');
});

test('adds a schedule that ends, due in a few days', async () => {
  const { scheduled } = app;
  const form = await scheduled.add();
  await form.name.fill('Car loan');
  await form.date.fill(days(3));
  await form.amount.fill('150');
  // Its last payment is part of what it matches.
  await form.query.fill(`payee ~ "car finance" and date <= ${days(3 + 31 * 5)}`);
  // Puts away the calendar, which covers the category, and not the panel with it.
  await form.query.press('Escape');
  await form.setCategory('Loans');
  await form.save();
  await expect(scheduled.schedule('Car loan')).toContainText('Not seen yet');
  await expect(scheduled.schedule('Car loan')).toContainText('-£150.00');
});

test('edits a schedule, and reorders the list', async () => {
  const { scheduled } = app;
  const form = await scheduled.edit('Car loan');
  await form.amount.fill('175');
  await form.save();
  await expect(scheduled.schedule('Car loan')).toContainText('-£175.00');

  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Netflix', 'Car loan']);
  await scheduled.moveUp('Car loan');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Car loan', 'Netflix']);
});

test('keeps each schedule’s buttons in view, however long its query', async () => {
  const { page, scheduled } = app;
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 1024, height: size.height });
  for (const label of ['Edit', 'Cancel', 'Delete']) {
    await expect(scheduled.schedule('Car loan').getByRole('button', { name: `${label} Car loan` })).toBeInViewport({ ratio: 1 });
  }
  await page.setViewportSize(size);
});

test('repeats a schedule every four weeks', async () => {
  const { scheduled } = app;
  const form = await scheduled.edit('Netflix');
  await form.date.fill(days(-2));
  await form.repeatEvery('4', 'Weeks');
  await expect(form.next).toHaveValue(days(26));
  await form.save();
  await expect(scheduled.schedule('Netflix')).toContainText('Every 4 weeks');
  await app.page.reload();
  await expect(scheduled.schedule('Netflix')).toContainText('Every 4 weeks');
});

test('shows what’s coming up this week, and what’s overdue, on the home page', async () => {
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
  // Added behind the app's back, so the list it already has needs loading again.
  await scheduled.goto();
  await expect(scheduled.schedule('Window cleaner').getByText('Late')).toBeVisible();
});

test('sorts the schedules by any column', async () => {
  const { scheduled } = app;
  await scheduled.sortBy('Scheduled transaction');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Car loan', 'Netflix', 'Window cleaner']);
  await scheduled.sortBy('Scheduled transaction');
  await expect.poll(() => scheduled.scheduleNames()).toEqual(['Window cleaner', 'Netflix', 'Car loan']);
  await expect(scheduled.handle('Netflix')).toBeDisabled();
  // A third time goes back to the order they're tried in, where they can be moved again.
  await scheduled.sortBy('Scheduled transaction');
  await expect(scheduled.handle('Netflix')).toBeEnabled();
});

test('opens a schedule from a transaction it matched', async () => {
  const { transactions, scheduled } = app;
  await transactions.goto();
  await transactions.transaction('Netflix').first().getByTitle('Edit this schedule').click();
  await expect(scheduled.form('Edit scheduled transaction').name).toHaveValue('Netflix');
  await scheduled.form('Edit scheduled transaction').dialog.getByRole('button', { name: 'Close' }).click();
});

test('cancels a schedule, which then only shows with the inactive ones', async () => {
  const { scheduled } = app;
  await scheduled.cancel('Window cleaner');
  await expect(scheduled.schedule('Window cleaner')).toHaveCount(0);
  await scheduled.toggleInactive();
  await expect(scheduled.schedule('Window cleaner')).toBeVisible();
  await scheduled.toggleInactive();
});

test('deletes a schedule', async () => {
  await app.scheduled.delete('Car loan');
  await expect(app.scheduled.schedule('Car loan')).toHaveCount(0);
});

test('matches an overdue payment to the transaction that paid it, and dismisses another', async () => {
  const { home, scheduled } = app;
  const [account] = await api.call<{ id: string }[]>('GET', '/accounts');
  await api.schedule({ name: 'Boiler cover', amount: -1800, anchorDate: days(-4), query: 'payee = boiler' });
  await api.schedule({ name: 'Magazine', amount: -600, anchorDate: days(-3), query: 'payee = magazine' });
  await api.transaction(account!.id, 'BC Services', -18.5, { date: days(-2) });
  await home.goto();
  await home.openOverdue('Boiler cover');
  await home.matchOverdue('Boiler cover', 'BC Services');
  await expect(home.upcoming).not.toContainText('Boiler cover');
  await home.openOverdue('Magazine');
  await home.dismissOverdue('Magazine');
  await expect(home.upcoming.getByText('Magazine')).toHaveCount(0);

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
  const { home, scheduled } = app;
  await api.schedule({ name: 'Salary', amount: 300000, anchorDate: days(5), categoryId: 'income', isSalary: true, query: 'payee = acme' });
  await home.goto();
  await home.changeUpcoming('Salary', { date: days(1), onTop: '1400', category: 'Subscriptions' });
  await expect(home.upcoming).toContainText('£4,400.00');
  await expect(home.upcoming).toContainText('£3,000.00 to Ready to Assign, £1,400.00 to Subscriptions');

  await scheduled.goto();
  const row = scheduled.schedule('Salary');
  await expect(row).toContainText('£1,400.00 to Subscriptions');
  await row.getByRole('button', { name: /^Change Salary/ }).click();
  await app.page.getByRole('button', { name: 'Put back as scheduled' }).click();
  await expect(row).not.toContainText('Just this once');
});

test('changes a payment months ahead, from the page of everything coming up', async () => {
  const { home, comingUp } = app;
  const { categories } = await api.call<{ categories: { id: string; name: string }[] }>('GET', '/categories');
  const categoryId = categories.find((category) => category.name === 'Subscriptions')!.id;
  await api.schedule({ name: 'Insurance', amount: -42000, anchorDate: days(100), frequency: 'once', categoryId, query: 'payee = insurer' });
  await home.goto();
  await home.viewAllUpcoming();
  await expect(comingUp.heading).toBeVisible();
  // The next month, to start with.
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
