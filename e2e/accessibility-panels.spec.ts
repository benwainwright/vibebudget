import { expect, test } from '@playwright/test';
import { budgetOn, problemsOn, SCREENS } from './accessibility.ts';
import type { App } from './pages/app.ts';
import { prepare } from './prepare.ts';

interface Opened {
  readonly what: string;
  readonly path: string;
  readonly open: (app: App) => Promise<unknown>;
  readonly on?: string;
}

const press = (name: string) => (app: App) => app.page.getByRole('button', { name }).first().click();

const openPopUp = (name: string) => async (app: App) => {
  await press(name)(app);
  await expect(app.page.getByRole('dialog')).toBeFocused();
};

const PANELS: Opened[] = [
  { what: 'a target', path: '/budget', open: ({ budget }) => budget.openTarget('Groceries') },
  { what: 'moving money', path: '/budget', open: ({ budget }) => budget.openMoveMoney('Groceries') },
  { what: 'covering a category', path: '/', open: ({ home }) => home.cover('Fun') },
  { what: 'a category', path: '/budget', open: ({ budget }) => budget.edit('Groceries'), on: 'computer' },
  { what: 'a category’s activity', path: '/budget', open: ({ budget }) => budget.openActivity('Groceries'), on: 'computer' },
  { what: 'editing a transaction', path: '/transactions', open: ({ transactions }) => transactions.menu('Bakery', 'Edit') },
  {
    what: 'splitting a transaction',
    path: '/transactions',
    open: ({ transactions }) => transactions.menu('Bakery', 'Split across categories'),
  },
  { what: 'why a transaction has its category', path: '/transactions', open: ({ transactions }) => transactions.whyCategory('Bakery') },
  { what: 'tagging a payee', path: '/transactions', open: ({ transactions }) => transactions.menu('Bakery', 'Tag Bakery') },
  {
    what: 'confirming changes from the search box',
    path: '/transactions',
    open: async ({ transactions }) => {
      await transactions.typeSearch('set payee = Baker where payee = Bakery');
      await transactions.search.press('Enter');
    },
  },
  { what: 'renaming a payee', path: '/settings/payees', open: ({ payees }) => payees.openRename('Bakery') },
  { what: 'a new rule', path: '/settings/rules', open: ({ rules }) => rules.add() },
  { what: 'a new scheduled payment', path: '/settings/scheduled', open: ({ scheduled }) => scheduled.add() },
  { what: 'changing a scheduled payment', path: '/', open: press('Change Rent') },
  { what: 'a new account', path: '/settings/accounts', open: press('Add account') },
  { what: 'choosing what’s on the home page', path: '/', open: ({ home }) => home.customise() },
];

const MENUS: Opened[] = [
  { what: 'a transaction’s menu', path: '/transactions', open: ({ transactions }) => transactions.openMenu('Bakery') },
  { what: 'the transaction list’s menu', path: '/transactions', open: ({ transactions }) => transactions.openOptions() },
  { what: 'chosen transactions', path: '/transactions', open: ({ transactions }) => transactions.choose('Bakery') },
  { what: 'the search suggestions', path: '/transactions', open: ({ transactions }) => transactions.search.click() },
  { what: 'an account’s menu', path: '/settings/accounts', open: ({ accounts }) => accounts.openMore('Current') },
  { what: 'ticked categories', path: '/budget', open: ({ budget }) => budget.tick('Groceries') },
  { what: 'a category’s scheduled payments', path: '/budget', open: openPopUp('scheduled payments for Rent') },
  { what: 'the category list', path: '/add', open: ({ page }) => page.getByLabel('Category', { exact: true }).click() },
  { what: 'a new scenario', path: '/forecast', open: ({ scenario }) => scenario.create() },
  { what: 'the More tab', path: '/', open: press('More'), on: 'phone' },
];

const openedOn = (all: Opened[], screen: string) => all.filter(({ on = screen }) => on === screen);

for (const { screen, options } of SCREENS) {
  test.describe(`on a ${screen}`, () => {
    const prepared = prepare((fixtures) => budgetOn({ ...fixtures, options }));
    const panels = openedOn(PANELS, screen);
    const menus = openedOn(MENUS, screen);

    for (const { what, path, open } of panels) {
      test(`anyone can use the panel for ${what}`, async () => {
        const { app } = prepared();
        await app.page.goto(path);
        await open(app);
        await expect(app.page.getByRole('dialog').first()).toBeVisible();
        expect(await problemsOn(app.page)).toEqual([]);
      });
    }

    for (const { what, path, open } of menus) {
      test(`anyone can use ${what}`, async () => {
        const { app } = prepared();
        await app.page.goto(path);
        await open(app);
        expect(await problemsOn(app.page, { hasMenuOpen: true })).toEqual([]);
      });
    }
  });
}
