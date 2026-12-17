import { expect, test, type Locator, type Page } from '@playwright/test';
import { E2E_PASSWORD, MOCK_BANK_URL } from '../playwright.config.ts';
import { Api } from './support.ts';

// One journey through the app, from an empty budget to a synced, fully
// assigned month. The steps build on each other, so they run in order.
test.describe.configure({ mode: 'serial' });

let page: Page;

test.beforeAll(async ({ browser, playwright }) => {
  // Starts from an empty app, whichever files ran before.
  await (await Api.fresh(playwright)).dispose();
  page = await browser.newPage();
});

test.afterAll(async () => {
  await page.close();
});

const readyToAssign = () => page.getByTestId('ready-to-assign');
/** An option in the open select's list. */
const option = (name: string) => page.locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${name}"]`);
const categoryRow = (name: string) => page.getByTestId(`category-${name}`);

/** Categorises a transaction in the "only uncategorised" list, which it then leaves. */
async function chooseCategory(payee: string, category: string) {
  const row = page.getByTestId(`transaction-${payee}`);
  await row.getByLabel(`Category for ${payee}`).click();
  await option(category).click();
  await expect(row).toHaveCount(0);
}

/** Adds a group or category with one of the Categories page's add forms. */
async function addNamed(form: string, name: string) {
  const add = page.getByRole('form', { name: form, exact: true });
  await add.getByLabel(`${form} name`).fill(name);
  await add.getByRole('button', { name: 'Add' }).click();
}

async function assign(category: string, amount: string) {
  const input = page.getByLabel(`Assigned to ${category}`);
  await input.fill(amount);
  await input.press('Enter');
}

test('rejects a wrong password, then signs in', async () => {
  await page.goto('/budget');
  await page.getByRole('textbox', { name: 'Password' }).fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Wrong password')).toBeVisible();

  await page.getByRole('textbox', { name: 'Password' }).fill(E2E_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(readyToAssign()).toContainText('£0.00');
  await expect(readyToAssign()).toContainText('All money assigned');
});

test('sets up category groups and categories', async () => {
  await page.getByRole('link', { name: 'adding some categories' }).click();
  for (const [group, categories] of [
    ['Bills', ['Rent', 'Subscriptions']],
    ['Everyday', ['Groceries']],
  ] as const) {
    await addNamed('Category group', group);
    await expect(page.getByTestId(`group-${group}`)).toBeVisible();
    for (const category of categories) {
      await addNamed(`Category in ${group}`, category);
      await expect(page.getByLabel(`Name of ${category}`)).toHaveValue(category);
    }
  }

  await page.getByRole('link', { name: 'Budget' }).first().click();
  for (const category of ['Rent', 'Subscriptions', 'Groceries']) await expect(categoryRow(category)).toBeVisible();
  await setTarget('Groceries', '300');
  await expect(categoryRow('Groceries')).toContainText('Target £300.00');
  // A target carries on into later months.
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(categoryRow('Groceries')).toContainText('Target £300.00');
  await page.getByRole('button', { name: 'Previous month' }).click();
});

/** Sets a category's target from the month the budget is showing. */
async function setTarget(category: string, amount: string) {
  await page.getByRole('button', { name: `Target for ${category}` }).click();
  const dialog = page.getByRole('dialog', { name: `Target for ${category}` });
  await dialog.getByLabel('I need').fill(amount);
  await dialog.getByRole('button', { name: 'Save target' }).click();
  await expect(dialog).toBeHidden();
}

test('links a bank through Enable Banking and imports its transactions', async () => {
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Link bank account' }).click();
  await page.getByText('Enable Banking', { exact: true }).click();
  await expect(page.getByText('through Enable Banking')).toBeVisible();
  await page.getByRole('button', { name: 'Mock Bank' }).click();

  // The mock bank approves access straight away and redirects back to the app.
  await expect(page).toHaveURL(/\/bank\/callback\?.*code=/);
  await expect(page.getByText('Linked 1 account')).toBeVisible();
  await page.getByRole('link', { name: 'Go to accounts' }).click();

  const account = page.getByTestId('account-Mock Bank Current Account ••4321');
  await expect(account).toContainText('£1,732.81');
  await expect(account).toContainText('Synced');
});

test('categorises imported transactions', async () => {
  await page.goto('/budget');
  await expect(page.getByText('4 transactions this month need a category.')).toBeVisible();
  await page.getByRole('link', { name: 'Categorise them' }).click();

  await chooseCategory('ACME Payroll', 'Ready to Assign');
  await chooseCategory('Landlord Ltd', 'Rent');
  await chooseCategory('Grocer & Co', 'Groceries');
  await chooseCategory('STREAMING SUBSCRIPTION', 'Subscriptions');

  await expect(page.getByText('No transactions.')).toBeVisible();
  await page.getByLabel('Only uncategorised').click();
  await expect(page.getByLabel('Only uncategorised')).not.toBeChecked();
  await expect(page.getByTestId(/^transaction-/)).toHaveCount(5);
  await expect(page.getByTestId('transaction-Landlord Ltd').getByLabel('Category for Landlord Ltd')).toHaveValue('Rent');
});

test('assigns income to categories until every pound has a job', async () => {
  await page.getByRole('link', { name: 'Budget' }).click();
  // £500 opening balance plus £2,500 salary.
  await expect(readyToAssign()).toContainText('£3,000.00');

  await assign('Rent', '1200');
  await assign('Groceries', '300');
  await assign('Subscriptions', '12.99');

  await expect(readyToAssign()).toContainText('£1,487.01');
  await expect(categoryRow('Rent').getByTestId('available')).toHaveText('£0.00');
  await expect(categoryRow('Groceries').getByTestId('available')).toHaveText('£245.80');
  await expect(categoryRow('Subscriptions').getByTestId('available')).toHaveText('£0.00');

  // Assigning more than you have shows up straight away.
  await assign('Rent', '2700');
  await expect(readyToAssign()).toContainText('-£12.99');
  await expect(readyToAssign()).toContainText('You have assigned more than you have');
  await assign('Rent', '1200');
  await expect(readyToAssign()).toContainText('£1,487.01');
});

test('rolls leftover money into next month', async () => {
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(categoryRow('Groceries').getByTestId('available')).toHaveText('£245.80');
  await expect(readyToAssign()).toContainText('£1,487.01');
  await page.getByRole('button', { name: 'Previous month' }).click();
});

test('syncs new transactions from the bank', async ({ request }) => {
  const created = await request.post(`${MOCK_BANK_URL}/enablebanking/mock/transactions`, {
    data: { amount: '-20.00', name: 'Grocer & Co' },
  });
  expect(created.ok()).toBe(true);

  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Sync' }).click();
  await expect(page.getByText('Imported 1 new transaction')).toBeVisible();
  await expect(page.getByTestId('account-Mock Bank Current Account ••4321')).toContainText('£1,712.81');

  // The new payment is categorised automatically from the last one to the same payee.
  await page.getByRole('link', { name: 'Budget' }).click();
  await expect(categoryRow('Groceries').getByTestId('available')).toHaveText('£225.80');
});

test('records and deletes a manual transaction', async () => {
  await page.getByRole('link', { name: 'Transactions' }).click();
  const form = page.getByRole('form', { name: 'Add transaction' });
  await form.getByLabel('Payee').fill('Corner shop');
  await form.getByLabel('Amount').fill('4.50');
  await form.getByRole('button', { name: 'Add' }).click();

  const row = page.getByTestId('transaction-Corner shop');
  await expect(row).toContainText('-£4.50');
  await row.getByRole('button', { name: 'Delete Corner shop' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row).toHaveCount(0);
});

test('keeps cash on hand, filled by transfers from another account', async () => {
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Add cash' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add cash on hand' });
  await expect(dialog.getByLabel('Account name')).toHaveValue('Cash');
  await dialog.getByRole('button', { name: 'Add account' }).click();
  await expect(page.getByTestId('account-Cash')).toBeVisible();

  await page.getByRole('link', { name: 'Transactions' }).click();
  const form = page.getByRole('form', { name: 'Add transaction' });
  await form.getByLabel('Amount').fill('20');
  await pick(form, 'Category', 'Transfer: Cash');
  // A transfer is named by its other account, so there's no payee to fill in.
  await expect(form.getByLabel('Payee')).toHaveCount(0);
  await form.getByRole('button', { name: 'Add' }).click();
  // The list opens on the first account, which the money comes out of.
  const transfer = page.getByTestId('transaction-');
  await expect(transfer).toHaveCount(1);
  await expect(transfer).toContainText('-£20.00');

  // The other side is in the cash account.
  await page.getByRole('link', { name: /^Cash.*£20\.00/ }).click();
  await expect(transfer).toHaveCount(1);
  await expect(transfer).toContainText('£20.00');
  await expect(transfer.getByLabel(/^Category for /)).toHaveValue(/^Transfer: /);
});

test('also links a bank through GoCardless', async () => {
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByRole('button', { name: 'Link bank account' }).click();
  await page.getByText('GoCardless', { exact: true }).click();
  await expect(page.getByText('through GoCardless')).toBeVisible();
  await page.getByRole('button', { name: 'Mock Bank' }).click();

  await expect(page).toHaveURL(/\/bank\/callback\?ref=/);
  await expect(page.getByText('Linked 1 account')).toBeVisible();
  await page.getByRole('link', { name: 'Go to accounts' }).click();
  await expect(page.getByTestId('account-Mock Bank Current Account ••5678')).toContainText('£1,732.81');
  // £20 less than the bank says: it went to the cash account.
  await expect(page.getByTestId('account-Mock Bank Current Account ••4321')).toContainText('£1,692.81');
});

test('links Monzo, which asks for approval in the Monzo app', async () => {
  await page.getByRole('button', { name: 'Link bank account' }).click();
  // Monzo is the default provider when it's set up.
  await expect(page.getByText('through Monzo')).toBeVisible();
  await page.getByRole('button', { name: 'Monzo' }).click();

  await expect(page).toHaveURL(/\/bank\/callback\?.*code=/);
  await expect(page.getByText('Open the Monzo app and allow access to your account')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Linked 1 account')).toBeVisible();
  await page.getByRole('link', { name: 'Go to accounts' }).click();

  const account = page.getByTestId('account-Monzo Current Account ••1234');
  await expect(account).toContainText('£1,307.90');
  await expect(account).toContainText('Reconnect by');
});

test('reconnects Monzo after its 90-day approval runs out', async ({ request }) => {
  expect((await request.post(`${MOCK_BANK_URL}/monzo/mock/expire`)).ok()).toBe(true);
  const account = page.getByTestId('account-Monzo Current Account ••1234');
  await account.getByRole('button', { name: 'Sync' }).click();
  await expect(page.getByText(/re-approve access every 90 days/)).toBeVisible();
  await expect(account).toContainText('Reconnect needed');
  await expect(page.getByText(/Monzo stopped sharing data, so it isn’t syncing/)).toBeVisible();

  await account.getByRole('button', { name: 'Reconnect' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Linked 1 account')).toBeVisible();
  await page.getByRole('link', { name: 'Go to accounts' }).click();
  await expect(account).toContainText('Reconnect by');
  await expect(account).toContainText('£1,307.90');
});

/** Picks an option from a select. */
async function pick(dialog: Locator, label: string, name: string) {
  await dialog.getByLabel(label, { exact: true }).click();
  await option(name).click();
}

test('categorises new bank transactions with rules and recurring transactions', async ({ request }) => {
  // A rule: anything roughly like "coffee shop" under £10 is Groceries.
  await page.getByRole('link', { name: 'Rules' }).click();
  await page.getByRole('button', { name: 'Add rule' }).click();
  let dialog = page.getByRole('dialog', { name: 'Add rule' });
  await dialog.getByLabel('Name').fill('Coffee');
  await dialog.getByTestId('condition-0').getByLabel('Text').fill('cofee shop');
  await dialog.getByRole('button', { name: 'Add condition' }).click();
  await pick(dialog.getByTestId('condition-1'), 'Type', 'Amount');
  await dialog.getByTestId('condition-1').getByLabel('To £').fill('10');
  await pick(dialog, 'Set category to', 'Groceries');
  await dialog.getByRole('button', { name: 'Save rule' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('rule-Coffee')).toContainText('Payee roughly matches “cofee shop”');
  await expect(page.getByTestId('rule-Coffee')).toContainText('Money out up to £10.00');

  // A recurring transaction: the gym, between £20 and £50 a month.
  await page.getByRole('link', { name: 'Scheduled' }).click();
  await page.getByRole('button', { name: 'Add scheduled transaction' }).click();
  dialog = page.getByRole('dialog', { name: 'Add scheduled transaction' });
  await dialog.getByLabel('Name').fill('Gym');
  await dialog.getByTestId('condition-0').getByLabel('Text').fill('gym');
  await dialog.getByRole('button', { name: 'Add condition' }).click();
  await pick(dialog.getByTestId('condition-1'), 'Type', 'Amount');
  await dialog.getByTestId('condition-1').getByLabel('From £').fill('20');
  await dialog.getByTestId('condition-1').getByLabel('To £').fill('50');
  await pick(dialog, 'Category (optional)', 'Subscriptions');
  await dialog.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('recurring-Gym')).toContainText('Not seen yet');

  for (const [amount, name] of [
    ['-4.20', 'Coffee Shop'],
    ['-35.00', 'PureGym Ltd'],
  ]) {
    const created = await request.post(`${MOCK_BANK_URL}/enablebanking/mock/transactions`, { data: { amount, name } });
    expect(created.ok()).toBe(true);
  }
  await page.getByRole('link', { name: 'Accounts' }).first().click();
  await page.getByTestId('account-Mock Bank Current Account ••4321').getByRole('button', { name: 'Sync' }).click();
  await expect(page.getByText('Imported 2 new transactions')).toBeVisible();

  await page.getByRole('link', { name: 'Scheduled' }).click();
  await expect(page.getByTestId('recurring-Gym')).toContainText('-£35.00');
  await page.getByTestId('recurring-Gym').getByRole('link', { name: '1 match' }).click();
  await expect(page.getByText('Showing transactions linked to Gym.')).toBeVisible();
  const gym = page.getByTestId('transaction-PureGym Ltd');
  await expect(gym.getByLabel('Category for PureGym Ltd')).toHaveValue('Subscriptions');
  await expect(gym).toContainText('Gym');
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByTestId('transaction-Coffee Shop').getByLabel('Category for Coffee Shop')).toHaveValue('Groceries');
});

test('splits a transaction and schedules another from the transaction list', async () => {
  const coffee = page.getByTestId('transaction-Coffee Shop');
  await coffee.getByRole('button', { name: 'More for Coffee Shop' }).click();
  await page.getByRole('menuitem', { name: 'Split across categories' }).click();
  const split = page.getByRole('form', { name: 'Split' });
  await split.getByLabel('Amount 1').fill('3.00');
  await pick(split.getByTestId('split-1'), 'Category 2', 'Subscriptions');
  await split.getByLabel('Amount 2').fill('1.20');
  await expect(split.getByTestId('split-left')).toContainText('All allocated');
  await split.getByRole('button', { name: 'Save split' }).click();
  await expect(split).toBeHidden();
  await expect(coffee.getByLabel('Category for Coffee Shop')).toHaveValue('Split: Groceries, Subscriptions');

  await page.getByTestId('transaction-PureGym Ltd').getByRole('button', { name: 'More for PureGym Ltd' }).click();
  await page.getByRole('menuitem', { name: 'Schedule this' }).click();
  const schedule = page.getByRole('form', { name: 'Scheduled transaction' });
  await expect(schedule.getByLabel('Amount', { exact: true })).toHaveValue('35.00');
  await schedule.getByLabel('Name').fill('PureGym');
  await schedule.getByRole('button', { name: 'Save scheduled transaction' }).click();
  await expect(schedule).toBeHidden();
  await page.getByRole('link', { name: 'Scheduled' }).click();
  await expect(page.getByTestId('recurring-PureGym')).toContainText('£35.00');
});

test('keeps a Monzo pot in step with a category group, once moving money is switched on', async () => {
  await page.getByRole('link', { name: 'Categories' }).click();
  const pots = page.getByTestId('pots');
  await expect(pots).toContainText('Preview only');
  await pick(page.getByTestId('group-Everyday'), 'Pot for Everyday', 'Bills');
  await expect(pots.getByTestId('pot-plan')).toContainText('Transfers the app would make');
  await expect(pots.getByTestId('pot-plan')).toContainText(/£[\d.,]+ into Bills/);

  // A switch only changes once its setting is saved in the cache, a moment after the click.
  const moveMoney = pots.getByRole('switch', { name: /^Move money between pots/ });
  await moveMoney.click();
  await expect(moveMoney).toBeChecked();
  await expect(pots).toContainText('Moving money');
  // The switch counts as a change, so the pots are brought into line a moment later,
  // after the moves have been shown with a chance to stop them.
  await expect(page.getByText(/Moving money between pots in \d+ seconds/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Moved money between 1 pot')).toBeVisible({ timeout: 25_000 });
  await expect(pots.getByTestId('pot-plan')).toContainText('Your pots match your budget.');
  await expect(pots.getByTestId('pot-history')).toContainText('Done');
});

test('auto budget tops categories up to their targets', async () => {
  await page.getByRole('link', { name: 'Budget' }).first().click();
  await setTarget('Rent', '1500');
  await expect(categoryRow('Rent')).toContainText('Target £1,500.00');
  await page.getByRole('button', { name: 'Auto budget' }).click();
  // £300 tops Rent up to its target. The PureGym payment scheduled earlier gets its £35 too
  // when it falls before the next pay day, which depends on today's date.
  await expect(page.getByText(/^Auto budget assigned £3(00|35)\.00$/)).toBeVisible();
  await expect(page.getByLabel('Assigned to Rent')).toHaveValue('1500.00');
});

test('shows a summary on the home page', async () => {
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'On budget accounts' })).toContainText('Mock Bank Current Account');
  await expect(page.getByRole('heading', { name: 'Bills at risk' })).toBeVisible();
});

test('merges payees, with a rule that renames them from then on', async () => {
  await page.getByRole('link', { name: 'Payees' }).click();
  await page.getByLabel('Choose Grocer & Co').click();
  await page.getByLabel('Choose Landlord Ltd').click();
  await page.getByRole('button', { name: 'Merge 2 payees' }).click();
  const name = page.getByRole('combobox', { name: 'Name to keep' });
  await name.fill('Everything');
  await page.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(page.getByText(/^Renamed \d+ transactions? to Everything and added 2 rules$/)).toBeVisible();
  await expect(page.getByTestId('payee-Everything')).toContainText('2 rules rename to this');
  await page.getByRole('link', { name: 'Rules' }).click();
  await expect(page.getByTestId('rule-Rename Grocer & Co to Everything')).toContainText('Renames to Everything');
});

test('signs out', async () => {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
