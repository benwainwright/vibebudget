import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  await api.linkMonzo();
  await api.categories({ Bills: ['Rent', 'Phone', 'Water'], Everyday: ['Groceries'] });
  const app = await signedIn({ browser, api });
  await app.budget.goto();
  return { app, api };
});

test('adds a group, and a category in it', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.addGroup('Treats');
  await budget.addCategory('Treats', 'Cinema');
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema']);
});

test('renames a category and a group', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.rename('Phone', 'Mobile');
  await expect(budget.category('Mobile')).toBeVisible();
  await budget.rename('Everyday', 'Day to day');
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Day to day', 'Treats']);
});

test('asks before losing a name that hasn’t been saved', async () => {
  const { budget, page } = prepared().app;
  const panel = await budget.edit('Rent');
  await panel.getByLabel('Name').fill('Mortgage');
  await page.keyboard.press('Escape');
  const asking = budget.dialog('Leave without saving?');
  await asking.getByRole('button', { name: 'Cancel' }).click();
  await expect(panel.getByLabel('Name')).toHaveValue('Mortgage');
  await budget.settled();
  await page.keyboard.press('Escape');
  await asking.getByRole('button', { name: 'Leave' }).click();
  await expect(panel).toBeHidden();
  await expect(budget.category('Rent')).toBeVisible();
});

test('shows no buttons on rows that can be right-clicked, until Tab reaches them', async () => {
  const { budget, page } = prepared().app;
  await budget.category('Rent').hover();
  const more = page.getByRole('button', { name: 'More for Rent' });
  await expect(more).toHaveCSS('opacity', '0');
  await expect(page.getByRole('button', { name: 'Edit Rent' })).toHaveCount(0);
  await budget.category('Rent').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeHidden();
});

test('hides a category, and moves another past it', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.hide('Mobile');
  await expect(budget.category('Mobile')).toHaveCount(0);
  await budget.moveUp('Water');
  await expect.poll(() => budget.categories('Bills')).toEqual(['Water', 'Rent']);
  await budget.show('Mobile');
  await expect.poll(() => budget.categories('Bills')).toEqual(['Water', 'Mobile', 'Rent']);
});

test('says how much money a group’s hidden categories hold', async () => {
  const { budget, page } = prepared().app;
  const hidden = page.getByRole('row', { name: /^In hidden categories/ });
  await budget.assign('Mobile', '50');
  await expect(budget.available('Mobile')).toHaveText(/£50\.00/);
  await expect(hidden).toHaveCount(0);
  await budget.hide('Mobile');
  await expect(hidden).toContainText('£50.00');
  await budget.show('Mobile');
  await expect(hidden).toHaveCount(0);
  await budget.assign('Mobile', '0');
  await expect(budget.available('Mobile')).toHaveText(/£0\.00/);
});

test('moves a category to another group, by dragging it or from its panel', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.dragOnto('Rent', 'Groceries');
  await expect.poll(() => budget.categories('Day to day')).toContain('Rent');
  const panel = await budget.edit('Water');
  await budget.pick({ within: panel, label: 'Group', name: 'Treats' });
  await budget.save(panel);
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema', 'Water']);
});

test('moves a group', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.moveUp('Treats');
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Treats', 'Day to day']);
  await app.reload();
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Treats', 'Day to day']);
  await expect.poll(() => budget.categories('Treats')).toEqual(['Cinema', 'Water']);
});

test('keeps a category in a pot', async () => {
  const { app, api } = prepared();
  const { budget } = app;
  const { pots } = await api.call<{ pots: { id: string; name: string }[] }>({ method: 'GET', path: '/pots' });
  const pot = pots[0]!;
  await budget.keepInPot('Cinema', pot.name);
  await expect
    .poll(async () => {
      const { categories } = await api.call<{ categories: { name: string; potId: string | null }[] }>({
        method: 'GET',
        path: '/categories',
      });
      return categories.find((category) => category.name === 'Cinema')?.potId;
    })
    .toBe(pot.id);
});

test('deletes a category, moving its money to another, and then its group', async () => {
  const { app } = prepared();
  const { budget } = app;
  await budget.assign('Cinema', '40');
  await budget.assign('Water', '12');
  await expect(budget.available('Water')).toHaveText('£12.00');
  await budget.delete({ name: 'Cinema', warning: 'Delete Cinema?', moveTo: 'Groceries' });
  await expect(budget.category('Cinema')).toHaveCount(0);
  await expect(budget.available('Groceries')).toHaveText('£40.00');
  await budget.delete({ name: 'Treats', warning: 'Delete Treats and its 1 category?', moveTo: 'Groceries' });
  await expect.poll(() => budget.groups()).toEqual(['Bills', 'Day to day']);
  await expect(budget.available('Groceries')).toHaveText('£52.00');
});
