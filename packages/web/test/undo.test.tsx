import { getCurrentMonth } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { keptChanges } from '#src/offline/kept-changes.ts';
import { listCategoryItems } from '#src/pages/BudgetPage/GroupRows/category-items.tsx';
import { account, mockApi, renderApp, transaction } from './support/harness.tsx';
import { budgetOf, line, savedCategory, savedGroup } from './support/budget-lines.ts';
import { goOffline } from './support/offline.ts';
import { gym, rent, setup as setupSchedules } from './support/recurring-page.tsx';
import { londis, setup as setupRules } from './support/rules-page.tsx';

const month = getCurrentMonth();

const nothing = () => undefined;

const targetRule = { amount: 5000, kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' } as const;

const undo = () => screen.findByRole('button', { name: 'Undo' });

async function rightClick({ user, row, item }: { user: ReturnType<typeof renderApp>['user']; row: string; item: string }) {
  await user.pointer({ keys: '[MouseRight]', target: await screen.findByTestId(row) });
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

async function putBackRentAmong(schedules: Record<string, unknown>[]) {
  const api = setupSchedules({
    'GET /api/recurring': schedules,
    'DELETE /api/recurring/s1': { ok: true },
    'POST /api/recurring': { ...rent, id: 'again' },
  });
  const { user } = renderApp('/settings/scheduled');
  await rightClick({ user, row: 'recurring-Rent', item: 'Delete' });
  await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }));
  await user.click(await undo());
  await waitFor(() => {
    expect(api.sent('POST', '/api/recurring')).toHaveLength(1);
  });
  expect(api.requests.filter(({ method }) => method !== 'GET').map(({ method }) => method)).toEqual(['DELETE', 'POST']);
  return api.bodies('POST', '/api/recurring')[0];
}

const putBackRent = (fields: Record<string, unknown>) => putBackRentAmong([{ ...rent, ...fields }, gym]);

describe('what can be undone', () => {
  it('puts a deleted rule back in its place', async () => {
    const api = setupRules({
      'DELETE /api/rules/r1': { ok: true },
      'POST /api/rules': { ...londis, id: 'again' },
    });
    const { user } = renderApp('/settings/rules');
    await rightClick({ user, row: 'rule-Londis', item: 'Delete' });
    const bubble = within(await screen.findByRole('tooltip'));
    expect(bubble.getByText('Delete the rule Londis? Transactions it already categorised keep their category.')).toBeInTheDocument();
    await user.click(bubble.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deleted Londis')).toBeInTheDocument();
    await user.click(await undo());
    const { name, enabled, query, categoryId, payee, memo } = londis;
    await waitFor(() => {
      expect(api.sent('POST', '/api/rules')[0]?.body).toEqual({ name, enabled, query, categoryId, payee, memo, before: 'r2' });
    });
  });

  it('keeps a deleted rule’s place while there’s no connection', async () => {
    setupRules();
    const { user } = renderApp('/settings/rules');
    const row = await screen.findByTestId('rule-Londis');
    goOffline();
    await user.pointer({ keys: '[MouseRight]', target: row });
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }));
    await user.click(await undo());
    await waitFor(() => {
      expect(keptChanges.all()).toMatchObject([{ method: 'DELETE' }, { method: 'POST', path: '/api/rules', body: { before: 'r2' } }]);
    });
    expect(screen.getAllByTestId(/^rule-/)[0]).toHaveTextContent('Londis');
  });

  it('puts a deleted schedule back in its place', async () => {
    expect(await putBackRent({})).toMatchObject({
      name: 'Rent',
      amount: -95_000,
      anchorDate: '2026-11-01',
      before: 's2',
      changes: [],
      dismissed: null,
    });
  });

  it('puts back the last schedule at the end', async () => {
    expect(await putBackRentAmong([gym, rent])).toMatchObject({ name: 'Rent', before: null });
  });

  it('puts back a deleted schedule’s changed and dismissed payments', async () => {
    const changed = { due: '2027-01-01', date: '2027-01-04', amount: -90_000, splits: [] };
    const over = { ...changed, due: '2026-10-01', date: '2026-10-02' };
    const sent = await putBackRent({ changes: [over, changed], settledByHand: { date: '2026-12-01', dismissed: true } });
    expect(sent).toMatchObject({ changes: [changed], dismissed: '2026-12-01' });
  });

  it('leaves out a payment dismissed too long ago to be overdue again', async () => {
    expect(await putBackRent({ settledByHand: { date: '2026-10-01', dismissed: true } })).toMatchObject({ dismissed: null });
  });

  it('puts a deleted target back', async () => {
    const path = `/api/budget/${month}/categories/Rent/target`;
    const api = mockApi({
      'GET /api/categories': { groups: [savedGroup('Bills', 1)], categories: [savedCategory('Rent', { groupId: 'Bills', sortOrder: 1 })] },
      [`GET /api/budget/${month}`]: budgetOf(month, { Bills: [line('Rent', { targetRule, target: 5000 })] }),
      [`PUT ${path}`]: { ok: true },
    });
    const { user } = renderApp('/budget');
    await rightClick({ user, row: 'category-Rent', item: 'Delete target' });
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deleted the target for Rent')).toBeInTheDocument();
    await user.click(await undo());
    await waitFor(() => {
      expect(api.bodies('PUT', path)).toMatchObject([{ amount: null }, { amount: 5000 }]);
    });
  });

  it('puts a removed split back', async () => {
    const splits = [
      { categoryId: 'a', amount: -300, payee: '', transferAccountId: null },
      { categoryId: 'b', amount: -200, payee: '', transferAccountId: null },
    ];
    const api = mockApi({
      'GET /api/accounts': [account()],
      'GET /api/transactions': {
        items: [transaction({ id: 'Shop', payee: 'Shop', amount: -500, categoryId: 'split', splits })],
        nextCursor: null,
      },
      'PUT /api/transactions/Shop/splits': { ok: true },
    });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByText(/^Split: /));
    await user.click(within(await screen.findByRole('form', { name: 'Split' })).getByRole('button', { name: 'Undo split' }));
    expect(await screen.findByText('Undid the split of Shop')).toBeInTheDocument();
    await user.click(await undo());
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/transactions/Shop/splits')).toEqual([{ splits: [] }, { splits }]);
    });
  });

  it('offers to delete a target only where there is one', () => {
    const labels = (deleteTarget?: () => void) =>
      listCategoryItems({ edit: nothing, remove: nothing, deleteTarget }).map(({ label }) => label);
    expect(labels()).toEqual(['Edit', 'Delete']);
    expect(labels(nothing)).toEqual(['Edit', 'Delete target', 'Delete']);
  });
});
