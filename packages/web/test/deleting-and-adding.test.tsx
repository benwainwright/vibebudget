import { currentMonth, type BudgetCategoryLine } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { reportApplied } from '#src/pages/RulesPage/report-applied.ts';
import { byDay } from '#src/pages/HistoryPage/by-day.ts';
import { budgetOf, line, savedCategory, savedGroup } from './support/budget-lines.ts';
import { account, chooseMore, mockApi, renderApp, transaction } from './support/harness.tsx';
import { setup as setupSchedules } from './support/recurring-page.tsx';
import { setup as setupRules } from './support/rules-page.tsx';
import { existing, setUp as setupScenarios } from './support/scenarios.tsx';

const month = currentMonth();

interface PressIn {
  user: ReturnType<typeof renderApp>['user'];
  name: string;
  button: string | RegExp;
}

async function pressIn({ user, name, button }: PressIn) {
  const panel = within(await screen.findByRole('dialog', { name }));
  await user.click(panel.getByRole('button', { name: button }));
}

const potMove = (at: string) =>
  ({ id: at, at, kind: 'pot', name: 'Bills', amount: 100, error: null }) as const;

const confirm = async () =>
  within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' });

const budget = (lines: BudgetCategoryLine[]) =>
  mockApi({
    'GET /api/categories': {
      groups: [savedGroup('Bills', 1)],
      categories: lines.map(({ id }, index) =>
        savedCategory(id, { groupId: 'Bills', sortOrder: index }),
      ),
    },
    [`GET /api/budget/${month}`]: budgetOf(month, { Bills: lines }),
  });

describe('deleting from the form a thing is changed in', () => {
  it('deletes a rule', async () => {
    const api = setupRules({ 'DELETE /api/rules/r1': { ok: true } });
    const { user } = renderApp('/settings/rules');
    await chooseMore({ user, name: 'Londis', item: 'Edit' });
    await pressIn({ user, name: 'Edit Londis', button: 'Delete Londis' });
    await user.click(await confirm());
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/rules/r1')).toHaveLength(1);
    });
  });

  it('deletes a scheduled payment', async () => {
    const api = setupSchedules({ 'DELETE /api/recurring/s1': { ok: true } });
    const { user } = renderApp('/settings/scheduled');
    await chooseMore({ user, name: 'Rent', item: 'Edit' });
    await pressIn({ user, name: 'Edit Rent', button: 'Delete Rent' });
    await user.click(await confirm());
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/recurring/s1')).toHaveLength(1);
    });
  });

  it('asks before deleting a transaction or an account', async () => {
    mockApi({
      'GET /api/accounts': [account({ name: 'Current' })],
      'GET /api/transactions': {
        items: [transaction({ id: 'Shop', payee: 'Shop' })],
        nextCursor: null,
      },
    });
    const { user, unmount } = renderApp('/transactions');
    await user.pointer({ keys: '[MouseRight]', target: await screen.findByText('Shop') });
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const form = within(await screen.findByRole('form', { name: 'Edit transaction' }));
    await user.click(form.getByRole('button', { name: /^Delete/ }));
    expect(await screen.findByRole('dialog', { name: /^Delete / })).toBeInTheDocument();
    unmount();

    const accounts = renderApp('/accounts');
    await accounts.user.click(await screen.findByRole('button', { name: 'More for Current' }));
    await accounts.user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    await pressIn({ user: accounts.user, name: 'Edit Current', button: /^Delete/ });
    expect(await screen.findByRole('dialog', { name: 'Delete Current?' })).toBeInTheDocument();
  });

  it('goes back to your budget once the scenario shown is deleted', async () => {
    const { api, user } = setupScenarios({ saved: [existing()], path: '/forecast?scenario=s1' });
    await user.click(await screen.findByRole('button', { name: 'Delete New job' }));
    await user.click(await confirm());
    expect(await screen.findByText('The budget balances')).toBeInTheDocument();
    expect(api.sent('DELETE', '/api/scenarios/s1')).toHaveLength(1);
  });

  it('opens a category or a group from its menu on the budget', async () => {
    budget([line('Rent')]);
    const { user } = renderApp('/budget');
    const edit = async (row: HTMLElement) => {
      await user.pointer({ keys: '[MouseRight]', target: row });
      await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    };
    await edit(await screen.findByTestId('category-Rent'));
    await pressIn({ user, name: 'Edit Rent', button: 'Cancel' });
    await edit(screen.getByTestId('group-Bills'));
    expect(await screen.findByRole('dialog', { name: 'Edit Bills' })).toBeInTheDocument();
  });
});

describe('pages with nothing on them yet', () => {
  it('adds the first rule', async () => {
    setupRules({ 'GET /api/rules': [] });
    const { user } = renderApp('/settings/rules');
    await user.click(await screen.findByRole('button', { name: 'Add your first rule' }));
    expect(await screen.findByRole('dialog', { name: 'Add rule' })).toBeInTheDocument();
  });

  it('adds the first scheduled payment', async () => {
    setupSchedules({ 'GET /api/recurring': [] });
    const { user } = renderApp('/settings/scheduled');
    await user.click(
      await screen.findByRole('button', { name: 'Add your first scheduled payment' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Add scheduled payment' }),
    ).toBeInTheDocument();
  });

  it('says no category matches a search for one to cover from', async () => {
    budget([line('Food', { available: -500 }), line('Rent', { available: 1000 })]);
    const { user } = renderApp('/cover/Food');
    await user.type(await screen.findByLabelText('Search categories'), 'zzz');
    expect(await screen.findByText('No categories match “zzz”.')).toBeInTheDocument();
  });
});

describe('what’s said', () => {
  it('leaves the year out of a day in this one', () => {
    expect(
      byDay([potMove('2026-12-14T12:00:00Z'), potMove('2025-12-14T12:00:00Z')]).map(
        ({ day }) => day,
      ),
    ).toEqual(['Monday 14 December', 'Sunday, 14 December 2025']);
  });

  it('says when applying the rules changed nothing', async () => {
    budget([]);
    renderApp('/budget');
    reportApplied({ categorised: 0, recategorised: 0, renamed: 0, memos: 0, linked: 0 });
    expect(await screen.findByText('No transactions needed changing')).toBeInTheDocument();
  });
});
