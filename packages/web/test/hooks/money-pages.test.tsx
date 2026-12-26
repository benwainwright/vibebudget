import { act, renderHook, waitFor } from '@testing-library/react';
import { currentMonth, type BudgetMonth, type Transaction } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useAddTransactionPage } from '#src/pages/AddTransactionPage/useAddTransactionPage.ts';
import { useEntryFields } from '#src/pages/AddTransactionPage/HandEntryForm/useEntryFields.ts';
import { useHandEntryForm } from '#src/pages/AddTransactionPage/HandEntryForm/useHandEntryForm.ts';
import { useParts } from '#src/pages/AddTransactionPage/HandEntryForm/useParts.ts';
import { useSaveEntry } from '#src/pages/AddTransactionPage/HandEntryForm/useSaveEntry.ts';
import { useBudgetActions } from '#src/pages/BudgetPage/BudgetActions/useBudgetActions.ts';
import { useBudgetPage } from '#src/pages/BudgetPage/useBudgetPage.ts';
import { useBudgetTable } from '#src/pages/BudgetPage/BudgetTable/useBudgetTable.ts';
import { useBudgetView } from '#src/pages/BudgetPage/useBudgetView.ts';
import { useAvailableCell } from '#src/pages/BudgetPage/GroupRows/AvailableCell/useAvailableCell.ts';
import { useGroupRows } from '#src/pages/BudgetPage/GroupRows/useGroupRows.ts';
import { useMonthHeading } from '#src/pages/BudgetPage/MonthHeading/useMonthHeading.ts';
import { useCategorise } from '#src/pages/CategorisePage/useCategorise.ts';
import { useCategoriseForm } from '#src/pages/CategorisePage/CategoriseForm/useCategoriseForm.ts';
import { useCategorisePage } from '#src/pages/CategorisePage/useCategorisePage.ts';
import { useComingUpPage } from '#src/pages/ComingUpPage/useComingUpPage.ts';
import { useCoverForm } from '#src/pages/CoverPage/CoverForm/useCoverForm.ts';
import { useCoverPage } from '#src/pages/CoverPage/useCoverPage.ts';
import { useMoveForm } from '#src/pages/MovePage/MoveForm/useMoveForm.ts';
import { useMovePage } from '#src/pages/MovePage/useMovePage.ts';
import { budget, month } from '#test/support/budget-page.tsx';
import { account, transaction } from '#test/support/harness.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const accounts = [account(), account({ id: 'cash', name: 'Cash' })] as never[];
const typed = transaction({
  id: 'typed',
  amount: -1000,
  payee: 'Pub',
  splits: [
    { categoryId: 'food', amount: -600, payee: '' },
    { categoryId: 'fun', amount: -400, payee: 'Ann' },
  ] as Transaction['splits'],
});
const bank = transaction({ id: 'bank', amount: -1100 });
const pairing = { typed, bank };
const thisMonth = budget() as unknown as BudgetMonth;
const [bills] = thisMonth.groups;
const lineOf = (id: string) => bills?.categories.find((line) => line.id === id) as never;

describe('useEntryFields', () => {
  it('starts blank, in the account asked for', () => {
    const fields = runHook(() => useEntryFields({ accounts, pairing: undefined }), { path: '/add?account=cash' }).current();
    expect(fields).toMatchObject({ direction: 'out', amount: '', payee: '', accountId: 'cash' });
  });

  it('starts from what was typed, with the bank’s amount', () => {
    const fields = runHook(() => useEntryFields({ accounts, pairing })).current();
    expect(fields).toMatchObject({ direction: 'out', amount: '11.00', payee: 'Pub' });
    const paidIn = { typed: transaction({ amount: 5 }), bank };
    expect(runHook(() => useEntryFields({ accounts, pairing: paidIn })).current().direction).toBe('in');
  });
});

const splitting = (from?: typeof pairing) => renderHook(() => useParts({ pairing: from, categoryId: 'food', total: 1000 })).result;

describe('useParts', () => {
  it('starts splitting with everything in the first part, and stops at one', () => {
    const result = splitting();
    expect(result.current.isSplitting).toBe(false);
    act(() => {
      result.current.addPart();
    });
    expect(result.current.parts).toEqual([
      { categoryId: 'food', amount: '10.00', payee: '' },
      { categoryId: null, amount: '', payee: '' },
    ]);
    act(() => {
      result.current.removePart(1);
    });
    expect(result.current.isSplitting).toBe(false);
  });

  it('adds, changes and removes parts of what was typed', () => {
    const result = splitting(pairing);
    act(() => {
      result.current.addPart();
    });
    act(() => {
      result.current.changePart(2, { amount: '1.00' });
    });
    act(() => {
      result.current.removePart(0);
    });
    expect(result.current.parts.map(({ amount }) => amount)).toEqual(['4.00', '1.00']);
  });
});

describe('useHandEntryForm', () => {
  it('shows what’s wrong once it’s tried, then saves', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useHandEntryForm({ accounts, onDone }), {
      routes: { 'POST /api/transactions/by-hand': { pendingImportId: null, awaitingBank: false, source: 'manual' } },
    });
    expect(hook.current().show('Missing')).toBeUndefined();
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(hook.current().show('Missing')).toBe('Missing');
    await hook.act(({ setAmount, setPayee, setCategoryId, setNote }) => {
      setAmount('4.50');
      setPayee(' Cafe ');
      setCategoryId('food');
      setNote(' cake ');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledOnce();
    });
    expect(hook.api.bodies('POST', '/api/transactions/by-hand')).toMatchObject([
      { amount: -450, payee: 'Cafe', note: 'cake', categoryId: 'food', splits: [] },
    ]);
  });
});

describe('useSaveEntry', () => {
  it('pairs what was typed with the bank’s transaction', async () => {
    const hook = runHook(() => useSaveEntry(pairing), { routes: { 'POST /api/transactions/typed/pair': ok } });
    const parts = [{ categoryId: 'food', amount: '11.00', payee: ' Ann ' }];
    const entry = {
      id: 'new',
      accountId: 'acc-1',
      date: '2026-12-01',
      payee: 'Pub',
      note: '',
      categoryId: null,
      direction: 'out' as const,
    };
    await hook.act(({ mutateAsync }) => mutateAsync({ ...entry, total: 1100, parts }));
    expect(hook.api.bodies('POST', '/api/transactions/typed/pair')).toEqual([
      { bankTransactionId: 'bank', splits: [{ categoryId: 'food', amount: -1100, payee: 'Ann' }] },
    ]);
    expect(document.body).toHaveTextContent('Paired with the bank’s transaction');
  });
});

describe('useAddTransactionPage', () => {
  it('waits for the pair in the address before giving the accounts', async () => {
    const hook = runHook(useAddTransactionPage, {
      path: '/add?pair=typed&with=bank',
      routes: {
        'GET /api/accounts': accounts,
        'GET /api/transactions/awaiting': [typed],
        'GET /api/transactions/typed/pair-options': [bank],
      },
    });
    expect(hook.current().accounts).toBeUndefined();
    await waitFor(() => {
      expect(hook.current()).toMatchObject({
        accounts: [{ id: 'acc-1' }, { id: 'cash' }],
        typed: { id: 'typed' },
        bank: { id: 'bank' },
        error: null,
      });
    });
  });
});

describe('useBudgetActions', () => {
  it('asks first, then does what was confirmed', async () => {
    const path = `/api/budget/${month}/reset-available`;
    const hook = runHook(() => useBudgetActions(month), { routes: { [`POST ${path}`]: ok } });
    hook.queryClient.setQueryData(['budget', month], budget());
    expect(hook.current().isConfirming).toBe(false);
    await hook.act(({ setConfirming }) => {
      setConfirming('available');
    });
    expect(hook.current().isConfirming).toBe(true);
    expect(hook.api.requests).toEqual([]);
    await hook.act(({ confirm }) => {
      confirm();
    });
    expect(hook.api.sent('POST', path)).toHaveLength(1);
  });
});

const saved = {
  groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }],
  categories: [{ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null }],
};

describe('useBudgetView', () => {
  it('leaves out hidden categories, and narrows to a search', async () => {
    const hook = runHook(() => useBudgetView(thisMonth.groups));
    expect(hook.current().lines.map(({ id }) => id)).not.toContain('water');
    expect(hook.current()).toMatchObject({ hasGroups: true, hasVisible: true, isSearching: false, chosen: [] });
    await hook.act(({ setSearch, tick }) => {
      setSearch('rent');
      tick(['rent'], true);
    });
    expect(hook.current().isSearching).toBe(true);
    expect(
      hook
        .current()
        .found.flatMap((group) => group.categories)
        .map(({ id }) => id),
    ).toEqual(['rent']);
    expect(hook.current().chosen.map(({ id }) => id)).toEqual(['rent']);
  });
});

describe('useBudgetTable', () => {
  it('opens and closes groups, but shows everything found by a search', async () => {
    const hook = runHook(() => {
      const view = useBudgetView(thisMonth.groups);
      return { view, table: useBudgetTable(view) };
    });
    expect(hook.current().table.nameOf('rent')).toBe('Rent');
    await hook.act(({ table }) => {
      table.toggleGroup('g1');
    });
    expect(hook.current().table.isExpanded('g1')).toBe(false);
    await hook.act(({ view }) => {
      view.setSearch('rent');
    });
    expect(hook.current().table.isExpanded('g1')).toBe(true);
  });

  it('shows a group as its lane is while something is dragged', () => {
    const hook = runHook(() => useBudgetTable(useBudgetView(thisMonth.groups)));
    const shown = hook.current().inLane(bills as never, [{ id: 'g1', items: ['power', 'rent', 'elsewhere'] }]);
    expect(shown.categories.map(({ id }) => id)).toEqual(['power', 'rent']);
  });

  it('saves a new order', async () => {
    const hook = runHook(() => useBudgetTable(useBudgetView(thisMonth.groups)), {
      routes: { 'GET /api/categories': saved, 'PUT /api/groups/order': ok, 'PUT /api/categories/order': ok },
    });
    await waitFor(() => {
      expect(hook.queryClient.getQueryData(['categories'])).toBeDefined();
    });
    await hook.act(({ reorderGroups, moveCategory }) => {
      reorderGroups(['g1']);
      moveCategory('rent', [{ id: 'g1', items: ['rent'] }]);
    });
    expect(hook.api.bodies('PUT', '/api/groups/order')).toEqual([{ ids: ['g1'] }]);
    expect(hook.api.bodies('PUT', '/api/categories/order')).toEqual([{ ids: ['rent'] }]);
  });
});

describe('useAvailableCell', () => {
  it.each([
    { id: 'rent', address: `/move/rent?month=${month}` },
    { id: 'power', address: `/cover/power?month=${month}` },
  ])('goes to $address', async ({ id, address }) => {
    const hook = runHook(() => useAvailableCell(lineOf(id), month), { path: '/budget' });
    await hook.act(({ moveMoney }) => {
      moveMoney();
    });
    expect(hook.address()).toBe(address);
  });
});

describe('useGroupRows', () => {
  it('finds the saved group and categories', async () => {
    const hook = runHook(() => useGroupRows({ month, group: bills as never, view: useBudgetView(thisMonth.groups) }), {
      routes: { 'GET /api/categories': saved },
    });
    expect(hook.current().savedGroup).toBeUndefined();
    await waitFor(() => {
      expect(hook.current().savedGroup).toMatchObject({ id: 'g1' });
    });
    expect(hook.current().tools.savedCategory('rent')).toMatchObject({ id: 'rent' });
    expect(hook.current().tools.savedCategory('power')).toBeUndefined();
  });
});

describe('useMonthHeading', () => {
  it('goes a month either way', async () => {
    const hook = runHook(() => useMonthHeading('2026-12'));
    await hook.act(({ goOn }) => {
      goOn();
    });
    expect(hook.address()).toBe('/budget/2027-01');
    await hook.act(({ goBack }) => {
      goBack();
    });
    expect(hook.address()).toBe('/budget/2026-11');
  });
});

describe('useBudgetPage', () => {
  it('gives the month in the address, and fetches the ones around it together', async () => {
    const hook = runHook(useBudgetPage, { path: '/budget/2026-12', at: '/budget/:month', routes: { 'GET /api/budget/2026-12': budget() } });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ month: '2026-12', view: { hasGroups: true } });
    });
    expect(hook.api.sent('GET', '/api/budgets').map(({ query }) => query.get('months'))).toEqual([
      '2026-08,2026-09,2026-10,2026-11,2027-01,2027-02,2027-03,2027-04',
    ]);
  });
});

const waiting = (key: string, importId: string | null = null) => ({ ...transaction({ id: key, amount: -500 }), key, importId });
const dashboard = (toCategorise: unknown[]) => ({ billsDue: [], billsAtRisk: [], upcoming: [], recent: [], toCategorise, month }) as never;
const NOW = currentMonth();

describe('useCategorise', () => {
  it('takes it off the list and spends from the category at once', async () => {
    const hook = runHook(useCategorise, { routes: { 'PATCH /api/transactions/t1': ok } });
    hook.queryClient.setQueryData(['dashboard'], dashboard([waiting('t1'), waiting('t2')]));
    hook.queryClient.setQueryData(['budget', NOW], budget());
    await hook.act(({ mutateAsync }) => mutateAsync({ item: waiting('t1'), categoryId: 'rent', isOnBudget: true }));
    expect(hook.queryClient.getQueryData(['dashboard'])).toMatchObject({ toCategorise: [{ key: 't2' }] });
    expect(hook.queryClient.getQueryData<BudgetMonth>(['budget', NOW])?.groups[0]?.categories[0]).toMatchObject({ available: 9500 });
  });

  it('leaves the budget alone for a payment that’s still pending', async () => {
    const hook = runHook(useCategorise, { routes: { 'PUT /api/pending/acc-1/p1': ok } });
    hook.queryClient.setQueryData(['budget', NOW], budget());
    await hook.act(({ mutateAsync }) => mutateAsync({ item: waiting('acc-1:p1', 'p1'), categoryId: 'rent', isOnBudget: true }));
    expect(hook.queryClient.getQueryData(['budget', NOW])).toEqual(budget());
    expect(hook.api.bodies('PUT', '/api/pending/acc-1/p1')).toEqual([{ categoryId: 'rent', transferAccountId: null }]);
  });
});

describe('useCategoriseForm', () => {
  const list = [waiting('t1'), waiting('t2')] as never[];
  const categorising = (items = list) => {
    const onClose = vi.fn();
    const hook = runHook(
      () => useCategoriseForm({ dashboard: dashboard(items), budget: thisMonth, list: items, item: items[0] as never, onClose }),
      { routes: { 'GET /api/accounts': accounts, 'PATCH /api/transactions/t1': ok } },
    );
    return { hook, onClose };
  };

  it('goes on to the next one', async () => {
    const { hook, onClose } = categorising();
    await waitFor(() => {
      expect(hook.current().accountName).toBe('Current');
    });
    await hook.act(({ choose }) => {
      choose({ id: 'rent', name: 'Rent' } as never);
    });
    expect(hook.address()).toBe('/categorise/t2');
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body).toHaveTextContent('Put Cafe in Rent');
  });

  it('closes after the last one', async () => {
    const { hook, onClose } = categorising(list.slice(0, 1));
    await hook.act(({ choose }) => {
      choose({ id: 'rent', name: 'Rent' } as never);
    });
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('useCategorisePage', () => {
  it.each([
    { path: '/categorise/t2', key: 't2' },
    { path: '/categorise/gone', key: 't1' },
  ])('shows $key at $path', async ({ path, key }) => {
    const hook = runHook(useCategorisePage, {
      path,
      at: '/categorise/:key',
      routes: { 'GET /api/dashboard': dashboard([waiting('t1'), waiting('t2')]), [`GET /api/budget/${NOW}`]: budget() },
    });
    expect(hook.current()).toMatchObject({ ready: null, list: [] });
    await waitFor(() => {
      expect(hook.current().item?.key).toBe(key);
    });
  });
});

describe('useComingUpPage', () => {
  it('keeps dates that make no sense to itself, until they do', async () => {
    const hook = runHook(useComingUpPage, { path: '/coming-up?from=2030-01-01&to=2030-02-01' });
    await hook.act(({ pickDates }) => {
      pickDates({ to: '2029-12-01' });
    });
    expect(hook.address()).toBe('/coming-up?from=2030-01-01&to=2030-02-01');
    expect(hook.current().shown).toEqual({ from: '2030-01-01', to: '2029-12-01' });
    await hook.act(({ pickDates }) => {
      pickDates({ to: '2030-03-01' });
    });
    expect(hook.address()).toBe('/coming-up?from=2030-01-01&to=2030-03-01');
    expect(hook.current().draft).toBeNull();
    await hook.act(({ pickPreset }) => {
      pickPreset('year');
    });
    expect(hook.address()).toBe('/coming-up?range=year');
  });

  it('puts payments in months', async () => {
    const payments = ['2030-01-05', '2030-01-09', '2030-02-01'].map((date) => ({ date }));
    const hook = runHook(useComingUpPage, {
      path: '/coming-up?from=2030-01-01&to=2030-02-01',
      routes: { 'GET /api/recurring/upcoming': payments },
    });
    await waitFor(() => {
      expect(hook.current().months.map(([shownMonth, due]) => [shownMonth, due.length])).toEqual([
        ['2030-01', 2],
        ['2030-02', 1],
      ]);
    });
  });
});

const MOVE = `/api/budget/${month}/move`;

describe('useCoverForm', () => {
  it('takes no more than the other category has, and closes once it’s covered', async () => {
    const onClose = vi.fn();
    const line = lineOf('power');
    const hook = runHook(
      () =>
        useCoverForm({ month, budget: thisMonth, group: bills as never, line, known: undefined, isNow: false, fromBudget: true, onClose }),
      {
        routes: { [`POST ${MOVE}`]: ok },
      },
    );
    expect(hook.current()).toMatchObject({ text: '5.00', isWrong: false });
    await hook.act(({ take }) => {
      take({ id: 'rent', name: 'Rent', available: 200 } as never);
    });
    expect(onClose).not.toHaveBeenCalled();
    await hook.act(({ take }) => {
      take({ id: 'rent', name: 'Rent', available: 10_000 } as never);
    });
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', MOVE)).toMatchObject([{ amount: 200 }, { amount: 500 }]);
    await hook.act(({ setText }) => {
      setText('nothing');
    });
    expect(hook.current().isWrong).toBe(true);
  });
});

describe('useCoverPage', () => {
  it('finds the category to cover', async () => {
    const hook = runHook(useCoverPage, {
      path: '/cover/power?month=2026-11',
      at: '/cover/:categoryId',
      routes: { 'GET /api/budget/2026-11': budget() },
    });
    expect(hook.current()).toMatchObject({ isLoading: true, found: null });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isLoading: false, fromBudget: true, found: { line: { id: 'power' }, isNow: false } });
    });
    expect(hook.current().known).toBeUndefined();
  });
});

describe('useMoveForm', () => {
  it('moves everything unless told otherwise, and never more than there is', async () => {
    const onGiven = vi.fn();
    const hook = runHook(() => useMoveForm({ month, budget: thisMonth, line: lineOf('rent'), given: false, onGiven }), {
      routes: { [`POST ${MOVE}`]: ok },
    });
    expect(hook.current()).toMatchObject({ text: '100.00', isTooMuch: false, isWrong: false });
    await hook.act(({ setText }) => {
      setText('100.01');
    });
    expect(hook.current()).toMatchObject({ isTooMuch: true, isWrong: true });
    await hook.act(({ setText }) => {
      setText('25');
    });
    await hook.act(({ give }) => {
      give({ id: 'power', name: 'Power' } as never);
    });
    expect(onGiven).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', MOVE)).toEqual([{ fromCategoryId: 'rent', toCategoryId: 'power', amount: 2500 }]);
    expect(document.body).toHaveTextContent('Moved £25.00 from Rent to Power');
  });
});

describe('useMovePage', () => {
  it('keeps showing what it had while it slides away', async () => {
    const hook = runHook(useMovePage, {
      path: `/move/rent?month=${month}`,
      at: '/move/:categoryId',
      routes: { [`GET /api/budget/${month}`]: budget() },
    });
    await waitFor(() => {
      expect(hook.current().found?.line).toMatchObject({ available: 10_000 });
    });
    await hook.act(({ give }) => {
      give();
    });
    hook.queryClient.setQueryData(['budget', month], { ...budget(), groups: [] });
    expect(hook.current()).toMatchObject({ isGiven: true, panel: { open: false }, found: { line: { available: 10_000 } } });
  });
});
