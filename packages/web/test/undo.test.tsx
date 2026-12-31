import { getCurrentMonth } from '@budget/core';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { listCategoryItems } from '#src/pages/BudgetPage/GroupRows/category-items.tsx';
import { account, mockApi, renderApp, transaction } from './support/harness.tsx';
import { budgetOf, line, savedCategory, savedGroup } from './support/budget-lines.ts';
import { rent, setup as setupSchedules } from './support/recurring-page.tsx';
import { londis, setup as setupRules } from './support/rules-page.tsx';

const month = getCurrentMonth();

const nothing = () => undefined;

const targetRule = { amount: 5000, kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' } as const;

const undo = () => screen.findByRole('button', { name: 'Undo' });

async function rightClick({ user, row, item }: { user: ReturnType<typeof renderApp>['user']; row: string; item: string }) {
  await user.pointer({ keys: '[MouseRight]', target: await screen.findByTestId(row) });
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

const AGAIN = '/api/recurring/again';

async function putBackRent(fields: Record<string, unknown>) {
  const api = setupSchedules({
    'GET /api/recurring': [{ ...rent, ...fields }],
    'DELETE /api/recurring/s1': { ok: true },
    'POST /api/recurring': { ...rent, id: 'again' },
    [`PUT ${AGAIN}/changes/2027-01-01`]: { ok: true },
    [`POST ${AGAIN}/payments/2026-12-01`]: { ok: true },
    'PUT /api/recurring/order': [],
  });
  const { user } = renderApp('/settings/scheduled');
  await rightClick({ user, row: 'recurring-Rent', item: 'Delete' });
  await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }));
  await user.click(await undo());
  await waitFor(() => {
    expect(api.sent('PUT', '/api/recurring/order')).toHaveLength(1);
  });
  return api;
}

const sentAgain = (api: ReturnType<typeof setupSchedules>) =>
  api.requests.filter(({ path }) => path.startsWith(AGAIN)).map(({ method, path, body }) => ({ method, path, body: body as unknown }));

describe('what can be undone', () => {
  it('puts a deleted rule back in its place', async () => {
    const api = setupRules({
      'DELETE /api/rules/r1': { ok: true },
      'POST /api/rules': { ...londis, id: 'again' },
      'PUT /api/rules/order': [],
    });
    const { user } = renderApp('/settings/rules');
    await rightClick({ user, row: 'rule-Londis', item: 'Delete' });
    const bubble = within(await screen.findByRole('tooltip'));
    expect(bubble.getByText('Delete the rule Londis? Transactions it already categorised keep their category.')).toBeInTheDocument();
    await user.click(bubble.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Deleted Londis')).toBeInTheDocument();
    await user.click(await undo());
    await waitFor(() => {
      expect(api.sent('PUT', '/api/rules/order')[0]?.body).toEqual({ ids: ['again', 'r2', 'r3', 'r4', 'r5'] });
    });
    const { name, enabled, query, categoryId, payee, memo } = londis;
    expect(api.sent('POST', '/api/rules')[0]?.body).toEqual({ name, enabled, query, categoryId, payee, memo });
  });

  it('puts a deleted schedule back in its place', async () => {
    const api = setupSchedules({
      'DELETE /api/recurring/s1': { ok: true },
      'POST /api/recurring': { ...rent, id: 'again' },
      'PUT /api/recurring/order': [],
    });
    const { user } = renderApp('/settings/scheduled');
    await rightClick({ user, row: 'recurring-Rent', item: 'Delete' });
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Delete' }));
    await user.click(await undo());
    await waitFor(() => {
      expect(api.sent('PUT', '/api/recurring/order')[0]?.body).toEqual({ ids: ['again', 's2', 's3', 's4'] });
    });
    expect(api.sent('POST', '/api/recurring')[0]?.body).toMatchObject({ name: 'Rent', amount: -95_000, anchorDate: '2026-11-01' });
  });

  it('puts back a deleted schedule’s changed and dismissed payments', async () => {
    const changed = { due: '2027-01-01', date: '2027-01-04', amount: -90_000, splits: [] };
    const over = { ...changed, due: '2026-10-01', date: '2026-10-02' };
    const api = await putBackRent({ changes: [over, changed], settledByHand: { date: '2026-12-01', dismissed: true } });
    expect(sentAgain(api)).toEqual([
      { method: 'PUT', path: `${AGAIN}/changes/2027-01-01`, body: { date: '2027-01-04', amount: -90_000, splits: [] } },
      { method: 'POST', path: `${AGAIN}/payments/2026-12-01`, body: { transactionId: null } },
    ]);
  });

  it('leaves out a payment dismissed too long ago to be overdue again', async () => {
    const api = await putBackRent({ settledByHand: { date: '2026-10-01', dismissed: true } });
    expect(sentAgain(api)).toEqual([]);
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
