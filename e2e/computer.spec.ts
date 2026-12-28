import { expect, test, type Locator } from '@playwright/test';
import { boxOf } from './pages/box.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const NAMES = Array.from({ length: 24 }, (...[, index]) => `Category ${String(index + 1).padStart(2, '0')}`);
const LONG = 'A long memo that says far more about this payment than could ever fit beside the name of who it was paid to';
const COMPUTER = { width: 1440, height: 700 };

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  await api.categories({ Everyday: NAMES });
  for (const index of NAMES.keys()) {
    await api.transaction({ accountId: current, payee: `Shop ${String(index + 1)}`, amount: -1 });
  }
  const { id: savings } = await api.account({ name: 'Savings' });
  for (const amount of [-5, -6]) {
    await api.transaction({ accountId: current, payee: '', amount, fields: { categoryId: 'transfer', transferAccountId: savings } });
  }
  await api.transaction({ accountId: current, payee: 'Bakery', amount: -1234.56, fields: { memo: LONG } });
  const app = await signedIn({ browser, api, options: { viewport: COMPUTER } });
  return { app, api };
});

const topOf = async (locator: Locator) => {
  const box = await boxOf(locator);
  return Math.round(box.y);
};

test('keeps the menu, Ready to Assign and the headings in view down a long budget', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  await budget.assigned('Category 24').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
  await expect(budget.readyToAssign).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('columnheader', { name: 'Assigned' })).toBeInViewport({ ratio: 1 });
  await expect(prepared().app.shell.mainMenu.getByRole('link', { name: 'Transactions' })).toBeInViewport({ ratio: 1 });
});

const bottomOf = async (locator: Locator) => {
  const { y: top, height } = await boxOf(locator);
  return top + height;
};

for (const width of [1440, 700, 390]) {
  test(`keeps the group’s name under the headings down a long budget, ${String(width)}px wide`, async () => {
    const { budget, page } = prepared().app;
    await page.setViewportSize({ ...COMPUTER, width });
    await budget.goto();
    await budget.assigned('Category 12').scrollIntoViewIfNeeded();
    await page.mouse.move(width / 2, 400);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
    const group = page.getByTestId('group-Everyday').getByRole('rowheader');
    await expect(group).toBeInViewport({ ratio: 1 });
    const headings = await bottomOf(page.getByRole('columnheader', { name: 'Assigned' }));
    expect(Math.abs((await topOf(group)) - headings)).toBeLessThanOrEqual(1);
    await page.setViewportSize(COMPUTER);
  });
}

for (const width of [700, 390]) {
  test(`keeps the totals of ticked categories clear of the tabs, ${String(width)}px wide`, async () => {
    const { budget, page } = prepared().app;
    await page.setViewportSize({ ...COMPUTER, width });
    await budget.goto();
    await budget.tick('Category 02');
    await expect(budget.summary).toBeVisible();
    const tabs = await boxOf(page.getByRole('navigation', { name: 'Tabs' }));
    expect(await bottomOf(budget.summary)).toBeLessThanOrEqual(tabs.y);
    await page.setViewportSize(COMPUTER);
  });
}

test('assigns down the budget from the keyboard, and ticks a run of categories with Shift', async () => {
  const { budget, page } = prepared().app;
  await budget.goto();
  await budget.assign('Category 01', '10');
  await expect(budget.assigned('Category 02')).toBeFocused();
  await page.keyboard.type('5');
  await page.keyboard.press('ArrowDown');
  await expect(budget.assigned('Category 03')).toBeFocused();
  await expect(budget.available('Category 01')).toHaveText('£10.00');
  await expect(budget.available('Category 02')).toHaveText('£5.00');

  await budget.tick('Category 02');
  await page.keyboard.down('Shift');
  await budget.pressRow(budget.category('Category 06'));
  await page.keyboard.up('Shift');
  await expect(page.getByRole('checkbox', { name: /^Choose Category/, checked: true })).toHaveCount(5);
});

for (const width of [1440, 1100, 800, 390]) {
  test(`shows every transaction at the same height, a day’s transfers too, ${String(width)}px wide`, async () => {
    const { transactions, page } = prepared().app;
    await page.setViewportSize({ ...COMPUTER, width });
    await transactions.goto();
    const rows = page.getByTestId(/^(transaction|transfers)-/);
    await expect(rows.first()).toBeVisible();
    await expect(transactions.collapsedTransfers).toBeVisible();
    const heights = await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().height));
    expect(new Set(heights).size, heights.join(' | ')).toBe(1);
    await page.setViewportSize(COMPUTER);
  });
}

const columnWidth = async (heading: Locator) => {
  const box = await boxOf(heading);
  return Math.round(box.width);
};

test('shows headings to sort by only where transactions are in columns', async () => {
  const { transactions, page } = prepared().app;
  const sort = page.getByRole('button', { name: 'Sort by payee' });
  await transactions.goto();
  await expect(sort).toBeVisible();
  await page.setViewportSize({ ...COMPUTER, width: 1000 });
  await expect(sort).toHaveCount(0);
  await transactions.choose('Bakery');
  await page.getByRole('checkbox', { name: 'Choose all shown' }).check();
  await expect(transactions.ticked('Shop 24')).toBeChecked();
  await page.setViewportSize(COMPUTER);
});

test('hides and resizes the columns of transactions, and remembers', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  await expect(transactions.transaction('Bakery').getByTestId('memo')).toHaveText(LONG);
  await transactions.openOptions();
  await page.getByRole('checkbox', { name: 'Note' }).uncheck();
  await page.keyboard.press('Escape');
  const [payee, category] = ['Payee', 'Category'].map((name) => page.getByRole('columnheader', { name }));
  const before = await columnWidth(payee!);
  const handle = await boxOf(page.getByRole('slider', { name: 'Resize payee' }));
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2 + 60, handle.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => columnWidth(payee!)).toBe(before + 60);
  const after = await columnWidth(category!);
  await page.reload();
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Note' })).toBeHidden();
  expect([await columnWidth(payee!), await columnWidth(category!)]).toEqual([before + 60, after]);
});

test('opens a transaction’s menu where it’s right-clicked, or from the keyboard', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  const edit = page.getByRole('menuitem', { name: 'Edit' });
  await transactions.openMenu('Bakery');
  await expect(edit).toBeInViewport({ ratio: 1 });
  await transactions.openMenu('Shop 24');
  await expect(edit).toHaveCount(1);
  await expect(edit).toBeInViewport({ ratio: 1 });
  await expect(edit).toBeFocused();
  await expect(edit).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Add rule' })).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  await expect(edit).toBeHidden();
  await transactions.ticked('Bakery').focus();
  await page.keyboard.press('Tab');
  const button = page.getByRole('button', { name: 'More for Bakery' });
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS('opacity', '1');
  await page.keyboard.press('Enter');
  await expect(edit).toBeInViewport({ ratio: 1 });
  await expect(edit).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('opens the row’s menu wherever in a row it’s right-clicked, transfers included', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  const edit = page.getByRole('menuitem', { name: 'Edit' });
  const bakery = transactions.transaction('Bakery');
  await bakery.hover();
  for (const part of [transactions.category('Bakery'), bakery.getByRole('button', { name: 'Show only Bakery' })]) {
    await part.click({ button: 'right' });
    await expect(edit).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(edit).toBeHidden();
  }
  await transactions.collapsedTransfers.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show these transfers' }).click();
  await expect(transactions.transaction('Transfer')).toHaveCount(2);
});

test('keeps the bar for ticked transactions clear of the bottom', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  await transactions.choose('Bakery');
  await expect(transactions.chosen).toBeVisible();
  expect(COMPUTER.height - (await bottomOf(transactions.chosen))).toBeGreaterThanOrEqual(16);
  await expect(page.getByRole('button', { name: 'Clear selection' })).toBeInViewport({ ratio: 1 });
});

test('keeps the headings of a long list of transactions in view', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  await expect(page.getByTestId('transaction-Bakery')).toBeVisible();
  const heading = page.getByRole('columnheader', { name: 'Payee' });
  const before = await topOf(heading);
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
  await expect(heading).toBeInViewport({ ratio: 1 });
  expect(await topOf(heading)).toBeLessThanOrEqual(before);
});

for (const width of [1440, 1000, 390]) {
  test(`keeps the search box in view down the transactions, and shows what it finds from the top, ${String(width)}px wide`, async () => {
    const { transactions, page } = prepared().app;
    await page.setViewportSize({ width, height: 500 });
    await transactions.goto();
    await expect(transactions.transaction('Bakery')).toBeVisible();
    await page.mouse.move(width / 2, 300);
    await page.mouse.wheel(0, 700);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(400);
    await expect(transactions.search).toBeInViewport({ ratio: 1 });
    await transactions.search.fill('payee ~ shop');
    await expect(transactions.transaction('Bakery')).toHaveCount(0);
    await expect(transactions.transactions.first()).toBeInViewport({ ratio: 1 });
    expect(await topOf(transactions.transactions.first())).toBeGreaterThanOrEqual(await bottomOf(transactions.search));
    await page.setViewportSize(COMPUTER);
  });
}

test('keeps the headings whole below the search box, and below what it says is wrong', async () => {
  const { transactions, page } = prepared().app;
  await transactions.goto();
  await expect(transactions.transaction('Bakery')).toBeVisible();
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
  const heading = page.getByRole('columnheader', { name: 'Payee' });
  expect(await topOf(heading)).toBeGreaterThanOrEqual(await bottomOf(transactions.search));
  await transactions.search.fill('amount = nothing');
  const problem = page.getByRole('alert');
  await expect(problem).toBeInViewport({ ratio: 1 });
  await expect.poll(async () => (await topOf(heading)) - (await bottomOf(problem))).toBeGreaterThanOrEqual(0);
});

test('lists the settings in groups down the side, and names the tab after the page', async () => {
  const { page } = prepared().app;
  await page.goto('/settings/rules');
  const nav = page.getByRole('navigation', { name: 'Settings' });
  await expect(nav).toContainText('Money');
  await expect(nav).toContainText('Automation');
  await expect(page).toHaveTitle('Rules · Budget');
  const payees = nav.getByRole('link', { name: 'Payees' });
  expect(await topOf(payees)).toBeGreaterThan(await topOf(nav.getByRole('link', { name: 'Rules' })));
  await payees.click();
  await expect(page).toHaveTitle('Payees · Budget');
});
