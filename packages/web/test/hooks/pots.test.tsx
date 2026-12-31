import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { usePayeeField } from '#src/components/domain/transactions/PayeeField/usePayeeField.ts';
import { usePotSelect } from '#src/components/domain/monzo/PotSelect/usePotSelect.ts';
import { usePotsNav } from '#src/components/features/frame/PotsNav/usePotsNav.ts';
import { usePotsPanel } from '#src/components/features/settings/PotsPanel/usePotsPanel.ts';
import { usePotPage } from '#src/pages/PotPage/usePotPage.ts';
import { useAutoBudgetPage } from '#src/pages/settings/AutoBudgetPage/useAutoBudgetPage.ts';
import { usePotSpending } from '#src/pages/TransactionsPage/PotSpending/usePotSpending.ts';
import { useIsSpendable } from '#src/pages/TransactionsPage/PotSpending/useIsSpendable.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import type { Account } from '@budget/core';
import { account } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const pot = account({ id: 'a2', name: 'Bills', pot: { accountId: 'acc-1', potId: 'p1', spentOn: null } });
const spentPot = account({ id: 'a3', name: 'Treats', pot: { accountId: 'acc-1', potId: 'p2', spentOn: 'fun' } });
const accounts = [account(), account({ id: 'gone', closed: true }), pot, spentPot];

describe('usePotSelect', () => {
  it('knows which pots are spent from', async () => {
    const hook = runHook(usePotSelect, { routes: { 'GET /api/accounts': accounts } });
    await waitFor(() => {
      expect([...hook.current().spent]).toEqual(['p2']);
    });
  });
});

describe('usePayeeField', () => {
  it('suggests the payees there are', async () => {
    const hook = runHook(usePayeeField, { routes: { 'GET /api/payees': [{ name: 'Cafe' }] } });
    await waitFor(() => {
      expect(hook.current().payees.data).toEqual<unknown>([{ name: 'Cafe' }]);
    });
  });
});

describe('usePotsNav', () => {
  it('leaves out closed accounts, and hides and shows pots', async () => {
    const hook = runHook(usePotsNav, {
      path: '/pots/acc-1/p1',
      routes: {
        'GET /api/accounts': accounts,
        'GET /api/pots/all': {
          accounts: [
            { accountId: 'acc-1', pots: [{ id: 'p1' }] },
            { accountId: 'gone', pots: [{ id: 'p9' }] },
          ],
          hiddenPotIds: ['p2'],
        },
        'PATCH /api/pots/settings': ok,
      },
    });
    await waitFor(() => {
      expect(hook.current().accounts.map(({ accountId }) => accountId)).toEqual(['acc-1']);
    });
    for (const potId of ['p1', 'p2']) {
      await hook.act(({ toggle }) => {
        toggle(potId);
      });
    }
    expect(hook.api.bodies('PATCH', '/api/pots/settings')[0]).toEqual({ hiddenPotIds: ['p2', 'p1'] });
    expect(hook.api.bodies('PATCH', '/api/pots/settings')).toHaveLength(2);
  });
});

describe('usePotsPanel', () => {
  const status = { pots: [], settings: { accountId: 'acc-1', enabled: false }, plan: null, error: null };

  it('shows a changed setting at once', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(usePotsPanel, {
      routes: { 'GET /api/pots': status, 'PATCH /api/pots/settings': () => saving.promise },
    });
    await waitFor(() => {
      expect(hook.current().status.data).toBeDefined();
    });
    await hook.act(({ save }) => {
      save.mutate({ enabled: true });
    });
    expect(hook.current().status.data?.settings).toMatchObject({ accountId: 'acc-1', enabled: true });
    saving.resolve(ok);
  });

  it('moves the money now, and is busy until it’s done', async () => {
    const moving = Promise.withResolvers();
    const hook = runHook(usePotsPanel, { routes: { 'GET /api/pots': status, 'POST /api/pots/sync': () => moving.promise } });
    await hook.act(({ sync }) => {
      void sync();
    });
    expect(hook.current().syncing).toBe(true);
    await hook.act(() => {
      moving.resolve({ made: [{ status: 'done' }], plan: null, busy: false });
    });
    await waitFor(() => {
      expect(hook.current().syncing).toBe(false);
    });
    expect(document.body).toHaveTextContent('Moved money between 1 pot');
  });
});

describe('useAutoBudgetPage', () => {
  const status = { pots: [], settings: { autoBudgetOnIncome: false }, plan: null, error: null };

  it('waits for the setting, then changes it at once', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(useAutoBudgetPage, {
      routes: { 'GET /api/pots': status, 'PATCH /api/pots/settings': () => saving.promise },
    });
    expect(hook.current().isOn).toBeUndefined();
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isOn: false });
    });
    await hook.act(({ switchTo }) => {
      switchTo(true);
    });
    expect(hook.current().isOn).toBe(true);
    expect(hook.api.bodies('PATCH', '/api/pots/settings')).toEqual([{ autoBudgetOnIncome: true }]);
    saving.resolve(ok);
  });
});

describe('usePotPage', () => {
  it('finds the pot in the address', async () => {
    const hook = runHook(usePotPage, {
      path: '/pots/acc-1/p1',
      at: '/pots/:accountId/:potId',
      routes: { 'GET /api/accounts': accounts },
    });
    expect(hook.current().pot).toBeUndefined();
    await waitFor(() => {
      expect(hook.current().pot).toMatchObject({ id: 'a2' });
    });
  });
});

const keptIn = (potId: string | null) => ({
  groups: [{ id: 'g1', name: 'Bills', potId: null }],
  categories: [{ id: 'c1', name: 'Rent', potId }],
});

describe('useIsSpendable', () => {
  it.each([
    { kept: keptIn(null), isSpendable: true },
    { kept: keptIn('p1'), isSpendable: false },
  ])('is $isSpendable once the categories say whether the budget keeps money in the pot', async ({ kept, isSpendable }) => {
    const hook = runHook(() => ({ isSpendable: useIsSpendable('p1'), known: useCategories().data }), {
      routes: { 'GET /api/categories': kept },
    });
    expect(hook.current().isSpendable).toBe(false);
    await waitFor(() => {
      expect(hook.current().known).toBeDefined();
    });
    expect(hook.current().isSpendable).toBe(isSpendable);
  });
});

describe('usePotSpending', () => {
  it('takes the pot off the budget once it’s spent from', async () => {
    const hook = runHook(() => usePotSpending({ pot: pot as Account }), { routes: { 'PUT /api/accounts/a2/spent-on': ok } });
    hook.queryClient.setQueryData(['accounts'], accounts);
    expect(hook.current().isOn).toBe(false);
    await hook.act(({ switchTo }) => {
      switchTo(true);
    });
    expect(hook.current().isOn).toBe(true);
    await hook.act(({ save }) => save.mutateAsync('fun'));
    expect(hook.queryClient.getQueryData<Account[]>(['accounts'])?.find(({ id }) => id === 'a2')).toMatchObject({
      onBudget: false,
      pot: { spentOn: 'fun' },
    });
    expect(hook.api.bodies('PUT', '/api/accounts/a2/spent-on')).toEqual([{ categoryId: 'fun' }]);
  });

  it('puts a pot back on the budget when switched off', async () => {
    const spent = { ...(pot as Account), pot: { ...(pot as Account).pot, spentOn: 'fun' } } as Account;
    const hook = runHook(() => usePotSpending({ pot: spent }), { routes: { 'PUT /api/accounts/a2/spent-on': ok } });
    await hook.act(({ switchTo }) => {
      switchTo(false);
    });
    expect(hook.api.bodies('PUT', '/api/accounts/a2/spent-on')).toEqual([{ categoryId: null }]);
  });
});
