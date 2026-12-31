import { addMonths, listMonths, requirePresent } from '@budget/core';
import { expect, test, type PlaywrightWorkerArgs } from '@playwright/test';
import { problemsOn } from './accessibility.ts';
import { boxOf } from './pages/box.ts';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api, MONTH } from './support.ts';

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 720 };
const NEXT_MONTH = addMonths(MONTH, 1);
const MONTH_AFTER_NEXT = addMonths(MONTH, 2);
const FIRST_MONTH = addMonths(MONTH, -3);
const MONTHS_BEFORE = listMonths(FIRST_MONTH, addMonths(MONTH, -1));
const TARGETS = [
  { name: 'Groceries', target: 100, spent: 150 },
  { name: 'Fun', target: 80, spent: 20 },
];

test.describe.configure({ mode: 'serial' });

async function startWithPoorTargets({ browser, playwright }: Pick<PlaywrightWorkerArgs, 'browser' | 'playwright'>) {
  const api = await Api.fresh(playwright);
  const { id: accountId } = await api.account({ name: 'Current', startingBalance: 1000 });
  const ids = new Map(Object.entries(await api.categories({ Everyday: ['Groceries', 'Fun', 'Holiday'] })));
  const idOf = (name: string) => requirePresent(ids.get(name));
  for (const { name, target, spent } of TARGETS) {
    const categoryId = idOf(name);
    await api.target({ categoryId, amount: target, month: FIRST_MONTH });
    for (const month of MONTHS_BEFORE) {
      await api.assign({ categoryId, amount: spent, month });
      await api.transaction({ accountId, payee: name, amount: -spent, fields: { categoryId, date: `${month}-05` } });
    }
    await api.assign({ categoryId, amount: target });
  }
  await api.assign({ categoryId: idOf('Groceries'), amount: 100, month: NEXT_MONTH });
  await api.assign({ categoryId: idOf('Holiday'), amount: 210, month: MONTH_AFTER_NEXT });
  const app = await signedIn({ browser, api });
  await app.home.goto();
  return { app, api };
}

test.describe('changing targets in a review', () => {
  const prepared = prepare(startWithPoorTargets);

  test('says which targets don’t fit, and what changing them does to the months already funded', async () => {
    const { review } = prepared().app;
    await expect(review.card).toContainText('2 targets don’t fit what you’ve been spending.');
    await review.open();
    await expect(review.suggestion('Groceries')).toContainText('You spent more than this');
    await expect(review.suggestion('Fun')).toContainText('You didn’t come close to this');
    await expect(review.newTarget('Groceries')).toHaveValue('150.00');
    await review.change('Groceries');
    await expect(review.effect).toContainText('Ready to Assign is £100.00 short of keeping every funded month funded.');
    await review.fromLater.click();
    await expect(review.effect).toContainText('Moves £100.00 out of other categories');
    await expect(review.effect).not.toContainText('left for auto budget');
    await review.change('Fun');
    await expect(review.effect).toContainText('Puts £60.00 back in Ready to Assign');
    await expect(review.effect).toContainText('Moves £40.00 out of other categories');
  });

  test('keeps the buttons still while it works out what changes', async () => {
    const { page, review } = prepared().app;
    for (const size of [PHONE, DESKTOP]) {
      await page.setViewportSize(size);
      const full = await boxOf(review.effect);
      await review.leave('Groceries');
      await review.leave('Fun');
      await expect(review.effect).toContainText('Choose a target to change');
      const empty = await boxOf(review.effect);
      expect(empty.height).toBe(full.height);
      await review.change('Groceries');
      await review.change('Fun');
      await expect(review.effect).toContainText('Moves £40.00 out of other categories');
    }
  });

  test('can be read and used by anyone, on a computer and a phone', async () => {
    const { page } = prepared().app;
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      expect(await problemsOn(page)).toEqual([]);
    }
  });

  test('changes the targets and the money already assigned, and has nothing more to review', async () => {
    const { page, budget, home, review } = prepared().app;
    await review.save();
    await expect(page.getByText(/^Reviewed /)).toBeVisible();
    await expect(home.heading).toBeVisible();
    await expect(review.card).toBeHidden();
    await budget.goto();
    await expect(budget.assigned('Groceries')).toHaveValue('150.00');
    await expect(budget.assigned('Fun')).toHaveValue('20.00');
    await budget.goto(NEXT_MONTH);
    await expect(budget.assigned('Groceries')).toHaveValue('150.00');
    await budget.goto(MONTH_AFTER_NEXT);
    await expect(budget.assigned('Holiday')).toHaveValue('170.00');
    await page.goto('/history');
    await expect(page.getByText(/^Changed what’s assigned in /).first()).toBeVisible();
    await page.goto('/review');
    await expect(page.getByText(/^You’ve reviewed /)).toBeVisible();
  });
});

test.describe('leaving targets alone in a review', () => {
  const prepared = prepare(startWithPoorTargets);

  test('changes no money, and has nothing more to review', async () => {
    const { page, budget, review } = prepared().app;
    await review.open();
    await review.change('Groceries');
    await review.leaveAsTheyAre();
    await expect(page.getByText(/^Reviewed /)).toBeVisible();
    await expect(review.card).toBeHidden();
    await budget.goto();
    await expect(budget.assigned('Groceries')).toHaveValue('100.00');
    await expect(budget.assigned('Fun')).toHaveValue('80.00');
  });
});
